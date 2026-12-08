"""Tests for saving scraped menus and recording when each hall's menu was synced (import_menus.py).

Run from the scraper directory:  python -m pytest
"""
from datetime import datetime, timezone

import pytest

from import_menus import save_menus, synced_hall_ids
from netnutrition_scraper import HALL_IDS

RAND_ID = HALL_IDS["Rand Dining Center"]
COMMONS_ID = HALL_IDS["The Commons Dining Center"]
NOW = datetime(2026, 12, 6, 6, 30, tzinfo=timezone.utc)


def dish(hall_id, name):
    return {"dining_hall_id": hall_id, "name": name, "category": None}


class FakeClient:
    """Records each request as (table, action, payload, filter) instead of calling Supabase."""

    def __init__(self, fail_on=None):
        self.calls = []
        self.fail_on = fail_on

    def table(self, name):
        client = self

        class Query:
            def __init__(self):
                self.call = [name, None, None, None]

            def upsert(self, rows, on_conflict):
                self.call[1:3] = ["upsert", (rows, on_conflict)]
                return self

            def update(self, values):
                self.call[1:3] = ["update", values]
                return self

            def in_(self, column, values):
                self.call[3] = (column, values)
                return self

            def execute(self):
                if client.fail_on == tuple(self.call[:2]):
                    raise RuntimeError("request failed")
                client.calls.append(tuple(self.call))

        return Query()


class TestSyncedHallIds:
    def test_lists_each_hall_once_in_order(self):
        rows = [dish(RAND_ID, "Pizza"), dish(COMMONS_ID, "Soup"), dish(RAND_ID, "Salad")]
        assert synced_hall_ids(rows) == sorted([RAND_ID, COMMONS_ID])

    def test_no_dishes_means_no_halls(self):
        assert synced_hall_ids([]) == []


class TestSaveMenus:
    def test_saves_dishes_in_batches_then_records_the_sync_time(self):
        rows = [dish(RAND_ID, "Pizza"), dish(RAND_ID, "Salad"), dish(COMMONS_ID, "Soup")]
        client = FakeClient()
        save_menus(client, rows, NOW, batch_size=2)
        assert client.calls == [
            ("menu_items", "upsert", (rows[:2], "dining_hall_id,name"), None),
            ("menu_items", "upsert", (rows[2:], "dining_hall_id,name"), None),
            ("dining_halls", "update", {"menus_updated_at": "2026-12-06T06:30:00+00:00"}, ("id", sorted([RAND_ID, COMMONS_ID]))),
        ]

    def test_only_halls_with_dishes_get_a_new_sync_time(self):
        client = FakeClient()
        save_menus(client, [dish(RAND_ID, "Pizza")], NOW)
        assert client.calls[-1][3] == ("id", [RAND_ID])

    def test_nothing_is_written_for_an_empty_scrape(self):
        client = FakeClient()
        save_menus(client, [], NOW)
        assert client.calls == []

    def test_a_failed_dish_save_leaves_the_sync_time_alone(self):
        client = FakeClient(fail_on=("menu_items", "upsert"))
        with pytest.raises(RuntimeError):
            save_menus(client, [dish(RAND_ID, "Pizza")], NOW)
        assert not any(table == "dining_halls" for table, *_ in client.calls)
