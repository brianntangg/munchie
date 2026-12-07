import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { CAPTION_MAX, deletePost, loadPost, loadPosts, MAX_DISH_TEXT, MAX_PHOTOS, onPostDeleted, PAGE_SIZE, PhotosNotAttachedError, publishPost, updateCaption } from '../posts';

// Replace the Supabase client with a fake whose responses each test controls.
// Query methods record their arguments in mockQueryCall and return the same chainable query;
// awaiting a list query resolves to mockListResult().
type AsyncCall = (...args: unknown[]) => Promise<unknown>;
const mockQueryCall = jest.fn<(method: string, ...args: unknown[]) => void>();
const mockListResult = jest.fn<AsyncCall>();
const mockMaybeSingle = jest.fn<AsyncCall>();
const mockInsert = jest.fn<AsyncCall>();
const mockUpsert = jest.fn<AsyncCall>();
const mockUpload = jest.fn<AsyncCall>();
const mockRemove = jest.fn<AsyncCall>();
const mockCreateSignedUrls = jest.fn<AsyncCall>();
jest.mock('../supabase', () => {
  const query: Record<string, unknown> = {
    maybeSingle: (...args: unknown[]) => mockMaybeSingle(...args),
    insert: (...args: unknown[]) => mockInsert(...args),
    upsert: (...args: unknown[]) => mockUpsert(...args),
    then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => mockListResult().then(resolve, reject),
  };
  for (const method of ['select', 'order', 'limit', 'eq', 'or', 'in', 'update', 'delete']) {
    query[method] = (...args: unknown[]) => {
      mockQueryCall(method, ...args);
      return query;
    };
  }
  return {
    supabase: {
      from: (table: string) => {
        mockQueryCall('from', table);
        return query;
      },
      storage: {
        from: () => ({
          upload: (...args: unknown[]) => mockUpload(...args),
          remove: (...args: unknown[]) => mockRemove(...args),
          createSignedUrls: (...args: unknown[]) => mockCreateSignedUrls(...args),
        }),
      },
    },
  };
});
const queryCalls = (method: string) => mockQueryCall.mock.calls.filter(([name]) => name === method).map(([, ...args]) => args);

const MAX_BYTES = 5 * 1024 * 1024;
const photo = (bytes: number) => btoa('\0'.repeat(bytes));
// The first photo is the cover (stored under the post's id); later ones are stored under their own ids.
const cover = { id: 'photo-0', base64: photo(10) };
const extra = (n: number, menuItemId?: string) => ({ id: `photo-${n}`, base64: photo(10), ...(menuItemId ? { menuItemId } : {}) });
const post = { id: 'post-1', userId: 'user-1', hallId: 'hall-1', caption: '  Great pasta  ', photos: [cover] };
const path = 'user-1/post-1.jpg';
const saved = { data: { id: 'post-1', author_id: 'user-1' }, error: null };

beforeEach(() => {
  jest.resetAllMocks();
  mockMaybeSingle.mockResolvedValue({ data: null, error: null });
  mockUpload.mockResolvedValue({ error: null });
  mockInsert.mockResolvedValue({ error: null });
  mockUpsert.mockResolvedValue({ error: null });
  mockRemove.mockResolvedValue({ error: null });
  mockListResult.mockResolvedValue({ data: [], error: null });
  mockCreateSignedUrls.mockResolvedValue({ data: [], error: null });
});

describe('publishPost photo size', () => {
  it('accepts a photo of exactly 5 MB', async () => {
    await expect(publishPost({ ...post, photos: [{ ...cover, base64: photo(MAX_BYTES) }] })).resolves.toBeUndefined();
    expect((mockUpload.mock.calls[0][1] as ArrayBuffer).byteLength).toBe(MAX_BYTES);
  });

  it('rejects a photo one byte over 5 MB without uploading', async () => {
    await expect(publishPost({ ...post, photos: [{ ...cover, base64: photo(MAX_BYTES + 1) }] })).rejects.toThrow('maximum 5 MB');
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('rejects an oversized extra photo before uploading any photo', async () => {
    await expect(publishPost({ ...post, photos: [cover, { ...extra(1), base64: photo(MAX_BYTES + 1) }] })).rejects.toThrow('maximum 5 MB');
    expect(mockUpload).not.toHaveBeenCalled();
  });
});

describe('publishPost validation', () => {
  it('needs at least one photo', async () => {
    await expect(publishPost({ ...post, photos: [] })).rejects.toThrow('Add a photo');
    expect(mockMaybeSingle).not.toHaveBeenCalled();
  });

  it('accepts the maximum number of photos and rejects one more', async () => {
    const photos = (count: number) => [cover, ...Array.from({ length: count - 1 }, (_, i) => extra(i + 1))];
    await expect(publishPost({ ...post, photos: photos(MAX_PHOTOS) })).resolves.toBeUndefined();
    jest.clearAllMocks();
    await expect(publishPost({ ...post, photos: photos(MAX_PHOTOS + 1) })).rejects.toThrow(`up to ${MAX_PHOTOS} photos`);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('rejects a photo that names both a menu dish and free text', async () => {
    await expect(publishPost({ ...post, photos: [{ ...cover, menuItemId: 'dish-1', dishText: 'Soup' }] })).rejects.toThrow('not both');
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it.each([['blank', '   '], ['empty', ''], ['too long', 'x'.repeat(MAX_DISH_TEXT + 1)]])('rejects %s free text before doing anything', async (_name, dishText) => {
    await expect(publishPost({ ...post, photos: [cover, { ...extra(1), dishText }] })).rejects.toThrow(`1 to ${MAX_DISH_TEXT} characters`);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('rejects a score on a photo without free text before doing anything', async () => {
    await expect(publishPost({ ...post, photos: [{ ...cover, menuItemId: 'dish-1', dishTextScore: 4 }] })).rejects.toThrow('labeled photo');
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it.each([0, 6, 2.5])('rejects a free-text score of %p before doing anything', async (dishTextScore) => {
    await expect(publishPost({ ...post, photos: [{ ...cover, dishText: 'Soup', dishTextScore }] })).rejects.toThrow('1 to 5');
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('accepts free text of exactly the maximum length', async () => {
    await expect(publishPost({ ...post, photos: [{ ...cover, dishText: 'x'.repeat(MAX_DISH_TEXT) }] })).resolves.toBeUndefined();
  });

  it('rejects the same dish on two photos before doing anything', async () => {
    await expect(publishPost({ ...post, photos: [{ ...cover, menuItemId: 'dish-1' }, extra(1, 'dish-1')] })).rejects.toThrow('only one photo');
    expect(mockUpload).not.toHaveBeenCalled();
  });
});

describe('publishPost success', () => {
  it('uploads to the owner folder and inserts the post with a trimmed caption', async () => {
    await publishPost(post);
    expect(mockUpload).toHaveBeenCalledWith(path, expect.any(ArrayBuffer), { contentType: 'image/jpeg', upsert: false });
    expect(mockInsert).toHaveBeenCalledWith({ id: 'post-1', author_id: 'user-1', dining_hall_id: 'hall-1', caption: 'Great pasta', photo_path: path });
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it("records the cover photo's dish on the post", async () => {
    await publishPost({ ...post, photos: [{ ...cover, menuItemId: 'dish-1' }] });
    expect(mockInsert).toHaveBeenCalledWith({ id: 'post-1', author_id: 'user-1', dining_hall_id: 'hall-1', menu_item_id: 'dish-1', caption: 'Great pasta', photo_path: path });
  });

  it('records free text for the cover and for extra photos, trimmed, instead of a menu dish', async () => {
    await publishPost({ ...post, photos: [{ ...cover, dishText: '  Grandma’s soup ' }, { ...extra(1), dishText: 'Mystery taco' }] });
    expect(mockInsert).toHaveBeenCalledWith({ id: 'post-1', author_id: 'user-1', dining_hall_id: 'hall-1', dish_text: 'Grandma’s soup', caption: 'Great pasta', photo_path: path });
    expect(mockUpsert).toHaveBeenCalledWith([{ id: 'photo-1', post_id: 'post-1', dining_hall_id: 'hall-1', slot: 1, photo_path: 'user-1/photo-1.jpg', dish_text: 'Mystery taco' }], { onConflict: 'id', ignoreDuplicates: true });
  });

  it('saves the score of free-text photos with the photo', async () => {
    await publishPost({ ...post, photos: [{ ...cover, dishText: 'Grandma’s soup', dishTextScore: 5 }, { ...extra(1), dishText: 'Mystery taco', dishTextScore: 2 }, { ...extra(2), dishText: 'Plain toast' }] });
    expect(mockInsert).toHaveBeenCalledWith({ id: 'post-1', author_id: 'user-1', dining_hall_id: 'hall-1', dish_text: 'Grandma’s soup', dish_text_score: 5, caption: 'Great pasta', photo_path: path });
    expect(mockUpsert).toHaveBeenCalledWith([
      { id: 'photo-1', post_id: 'post-1', dining_hall_id: 'hall-1', slot: 1, photo_path: 'user-1/photo-1.jpg', dish_text: 'Mystery taco', dish_text_score: 2 },
      { id: 'photo-2', post_id: 'post-1', dining_hall_id: 'hall-1', slot: 2, photo_path: 'user-1/photo-2.jpg', dish_text: 'Plain toast' },
    ], { onConflict: 'id', ignoreDuplicates: true });
  });

  it('stores the cover under the post id and extra photos under their own ids, then attaches them in one request', async () => {
    await publishPost({ ...post, photos: [{ ...cover, menuItemId: 'dish-1' }, extra(1, 'dish-2'), extra(2)] });
    expect(mockUpload.mock.calls.map(([photoPath]) => photoPath)).toEqual([path, 'user-1/photo-1.jpg', 'user-1/photo-2.jpg']);
    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    expect(mockUpsert).toHaveBeenCalledWith([
      { id: 'photo-1', post_id: 'post-1', dining_hall_id: 'hall-1', slot: 1, photo_path: 'user-1/photo-1.jpg', menu_item_id: 'dish-2' },
      { id: 'photo-2', post_id: 'post-1', dining_hall_id: 'hall-1', slot: 2, photo_path: 'user-1/photo-2.jpg' },
    ], { onConflict: 'id', ignoreDuplicates: true });
    expect(mockInsert.mock.invocationCallOrder[0]).toBeLessThan(mockUpsert.mock.invocationCallOrder[0]);
  });
});

describe('publishPost retries', () => {
  it('does nothing when a one-photo post already exists', async () => {
    mockMaybeSingle.mockResolvedValue(saved);
    await publishPost(post);
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('only finishes attaching the extra photos when the post already exists', async () => {
    mockMaybeSingle.mockResolvedValue(saved);
    await publishPost({ ...post, photos: [cover, extra(1)] });
    expect(mockUpload.mock.calls.map(([photoPath]) => photoPath)).toEqual(['user-1/photo-1.jpg']);
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockUpsert).toHaveBeenCalledTimes(1);
  });

  it('refuses to add photos to a post written by someone else', async () => {
    mockMaybeSingle.mockResolvedValue({ data: { id: 'post-1', author_id: 'user-2' }, error: null });
    await expect(publishPost({ ...post, photos: [cover, extra(1)] })).rejects.toThrow('another member');
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('still creates the post when the photo was already uploaded (409)', async () => {
    mockUpload.mockResolvedValue({ error: { statusCode: '409', message: 'The resource already exists' } });
    await publishPost(post);
    expect(mockInsert).toHaveBeenCalledTimes(1);
  });
});

describe('publishPost failures', () => {
  it('throws when the existing-post check fails', async () => {
    const checkError = new Error('network down');
    mockMaybeSingle.mockResolvedValue({ data: null, error: checkError });
    await expect(publishPost(post)).rejects.toBe(checkError);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('throws other upload errors without inserting', async () => {
    const uploadError = { statusCode: '500', message: 'Storage unavailable' };
    mockUpload.mockResolvedValue({ error: uploadError });
    await expect(publishPost(post)).rejects.toBe(uploadError);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('removes every uploaded photo when the insert fails and no post was saved', async () => {
    const insertError = { code: '23514', message: 'check violation' };
    mockInsert.mockResolvedValue({ error: insertError });
    await expect(publishPost({ ...post, photos: [cover, extra(1)] })).rejects.toBe(insertError);
    expect(mockRemove).toHaveBeenCalledWith([path, 'user-1/photo-1.jpg']);
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('succeeds without cleanup when the insert errored but the post was saved', async () => {
    mockInsert.mockResolvedValue({ error: { message: 'connection reset' } });
    mockMaybeSingle
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: { id: 'post-1' }, error: null });
    await expect(publishPost(post)).resolves.toBeUndefined();
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('still attaches the extra photos when the insert errored but the post was saved', async () => {
    mockInsert.mockResolvedValue({ error: { message: 'connection reset' } });
    mockMaybeSingle
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: { id: 'post-1' }, error: null });
    await publishPost({ ...post, photos: [cover, extra(1)] });
    expect(mockUpsert).toHaveBeenCalledTimes(1);
  });

  // Review of #56: a retry must not count someone else's post with the same id as its own.
  it("only counts the member's own post as saved after an insert error", async () => {
    mockInsert.mockResolvedValue({ error: { message: 'connection reset' } });
    mockMaybeSingle
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: { id: 'post-1' }, error: null });
    await publishPost(post);
    expect(queryCalls('eq').slice(-2)).toEqual([['id', 'post-1'], ['author_id', 'user-1']]);
  });

  it("fails and cleans up when the post id turns out to be someone else's", async () => {
    const insertError = { code: '23505', message: 'duplicate key' };
    mockInsert.mockResolvedValue({ error: insertError });
    // Like the database: another author's post with this id exists, and is found only by a lookup that does not
    // filter by author. So this fails if publishPost stops limiting the lookup to the member's own posts.
    mockMaybeSingle
      .mockResolvedValueOnce({ data: null, error: null })
      .mockImplementationOnce(async () => ({ data: queryCalls('eq').some(([column, value]) => column === 'author_id' && value === 'user-1') ? null : { id: 'post-1' }, error: null }));
    await expect(publishPost(post)).rejects.toBe(insertError);
    expect(mockRemove).toHaveBeenCalledWith([path]);
  });

  it('keeps the photos when it cannot confirm whether the post was saved', async () => {
    const insertError = { message: 'connection reset' };
    mockInsert.mockResolvedValue({ error: insertError });
    mockMaybeSingle
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'still offline' } });
    await expect(publishPost(post)).rejects.toBe(insertError);
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('throws when the extra photos cannot be attached, keeping the post and its photos so a retry can finish', async () => {
    const attachError = { code: '42501', message: 'permission denied' };
    mockUpsert.mockResolvedValue({ error: attachError });
    const failure = await publishPost({ ...post, photos: [cover, extra(1)] }).catch((error: unknown) => error);
    // A distinct error, so the form knows the post is live and locks the draft instead of treating it as unsaved.
    expect(failure).toBeInstanceOf(PhotosNotAttachedError);
    expect((failure as PhotosNotAttachedError).attachError).toBe(attachError);
    expect(mockRemove).not.toHaveBeenCalled();
  });
});

// A photo of a post as returned by the feed query: slot 0 is the cover, stored under the post id.
const photoRow = (postId: string, slot: number, fields: object = {}) => {
  const id = slot === 0 ? postId : `${postId}-${slot}`;
  return { id, slot, photo_path: `user-1/${id}.jpg`, menu_item_id: null, menu_item_score: null, dish_text: null, dish_text_score: null, menu_items: null, ...fields };
};
const row = (id: string, photos = [photoRow(id, 0)]) => ({ id, author_id: 'user-1', photo_path: `user-1/${id}.jpg`, caption: '', profiles: { display_name: 'Alice' }, dining_halls: { name: 'Rand' }, post_photos: photos });
const { post_photos: _unused, ...withoutPhotos } = row('x');

describe('loadPosts filters', () => {
  it('loads the newest page with no filters', async () => {
    await loadPosts();
    expect(queryCalls('order')).toEqual([['created_at', { ascending: false }], ['id', { ascending: false }]]);
    expect(queryCalls('limit')).toEqual([[PAGE_SIZE]]);
    expect(queryCalls('eq')).toEqual([]);
    expect(queryCalls('or')).toEqual([]);
  });

  it('filters by dining hall', async () => {
    await loadPosts(undefined, { hallId: 'hall-1' });
    expect(queryCalls('eq')).toEqual([['dining_hall_id', 'hall-1']]);
  });

  it('filters by author', async () => {
    await loadPosts(undefined, { authorId: 'user-1' });
    expect(queryCalls('eq')).toEqual([['author_id', 'user-1']]);
  });

  it('filters by followed authors', async () => {
    await loadPosts(undefined, { authorIds: ['user-1', 'user-2'] });
    expect(queryCalls('in')).toEqual([['author_id', ['user-1', 'user-2']]]);
  });

  it('returns no posts when nobody is followed', async () => {
    await expect(loadPosts(undefined, { authorIds: [] })).resolves.toEqual([]);
    expect(mockListResult).not.toHaveBeenCalled();
  });

  it('continues after the cursor, breaking timestamp ties by id', async () => {
    await loadPosts({ created_at: '2026-10-01T12:00:00Z', id: 'post-9' });
    expect(queryCalls('or')).toEqual([['created_at.lt.2026-10-01T12:00:00Z,and(created_at.eq.2026-10-01T12:00:00Z,id.lt.post-9)']]);
  });
});

describe('loadPosts results', () => {
  it('returns an empty page without requesting photo links', async () => {
    await expect(loadPosts()).resolves.toEqual([]);
    expect(mockCreateSignedUrls).not.toHaveBeenCalled();
  });

  it('attaches a one-hour photo link to each photo, or null when none is returned', async () => {
    mockListResult.mockResolvedValue({ data: [row('a'), row('b'), row('c')], error: null });
    mockCreateSignedUrls.mockResolvedValue({ data: [{ signedUrl: 'https://photos/a' }, { signedUrl: null }], error: null });
    const posts = await loadPosts();
    expect(mockCreateSignedUrls).toHaveBeenCalledWith(['user-1/a.jpg', 'user-1/b.jpg', 'user-1/c.jpg'], 3600);
    expect(posts.map((p) => p.photos.map((photo) => photo.imageUrl))).toEqual([['https://photos/a'], [null], [null]]);
  });

  it('puts a post\'s photos in slot order, cover first, and links each to its own file', async () => {
    mockListResult.mockResolvedValue({ data: [row('a', [photoRow('a', 2), photoRow('a', 0), photoRow('a', 1)]), row('b')], error: null });
    mockCreateSignedUrls.mockResolvedValue({ data: ['a', 'a-1', 'a-2', 'b'].map((name) => ({ signedUrl: `https://photos/${name}` })), error: null });
    const [first, second] = await loadPosts();
    expect(mockCreateSignedUrls).toHaveBeenCalledWith(['user-1/a.jpg', 'user-1/a-1.jpg', 'user-1/a-2.jpg', 'user-1/b.jpg'], 3600);
    expect(first.photos.map((photo) => [photo.id, photo.imageUrl])).toEqual([['a', 'https://photos/a'], ['a-1', 'https://photos/a-1'], ['a-2', 'https://photos/a-2']]);
    expect(second.photos.map((photo) => photo.imageUrl)).toEqual(['https://photos/b']);
  });

  it('does not expose the raw photo rows on the post', async () => {
    mockListResult.mockResolvedValue({ data: [row('a')], error: null });
    const [first] = await loadPosts();
    expect(first).not.toHaveProperty('post_photos');
    expect(first).toMatchObject({ id: 'a', profiles: { display_name: 'Alice' }, dining_halls: { name: 'Rand' } });
  });

  it('throws when the query fails', async () => {
    const queryError = { message: 'permission denied' };
    mockListResult.mockResolvedValue({ data: null, error: queryError });
    await expect(loadPosts()).rejects.toBe(queryError);
  });

  it('throws when photo links cannot be created', async () => {
    const urlError = { message: 'storage unavailable' };
    mockListResult.mockResolvedValue({ data: [row('a')], error: null });
    mockCreateSignedUrls.mockResolvedValue({ data: null, error: urlError });
    await expect(loadPosts()).rejects.toBe(urlError);
  });
});

// A photo tagged with a dish, as returned with the dish name joined in.
const dishPhoto = (postId: string, slot: number, itemId: string, dishName: string, score: number | null = null) => photoRow(postId, slot, { menu_item_id: itemId, menu_item_score: score, menu_items: { name: dishName } });
const dishPost = (id: string, authorId: string, photos: ReturnType<typeof photoRow>[]) => ({ ...row(id, photos), author_id: authorId });

describe('loadPosts dishes', () => {
  it("shows each photo's dish with the score saved on that photo", async () => {
    mockListResult.mockResolvedValue({ data: [dishPost('a', 'alice', [dishPhoto('a', 0, 'dish-1', 'Achiote Chicken', 4)]), dishPost('b', 'bob', [dishPhoto('b', 0, 'dish-1', 'Achiote Chicken', 2)]), row('c')], error: null });
    const posts = await loadPosts();
    expect(posts.map((p) => p.photos[0].dish)).toEqual([{ name: 'Achiote Chicken', score: 4 }, { name: 'Achiote Chicken', score: 2 }, null]);
  });

  // Review of #56: a post's stars are the score given with that post, not the author's current rating.
  it('keeps each post of the same dish at its own score', async () => {
    mockListResult.mockResolvedValue({ data: [dishPost('friday', 'alice', [dishPhoto('friday', 0, 'dish-1', 'Achiote Chicken', 2)]), dishPost('monday', 'alice', [dishPhoto('monday', 0, 'dish-1', 'Achiote Chicken', 5)])], error: null });
    const posts = await loadPosts();
    expect(posts.map((p) => p.photos[0].dish?.score)).toEqual([2, 5]);
  });

  it('gives each photo of one post its own dish and score, and leaves untagged photos without one', async () => {
    mockListResult.mockResolvedValue({ data: [dishPost('a', 'alice', [dishPhoto('a', 0, 'dish-1', 'Achiote Chicken', 4), dishPhoto('a', 1, 'dish-2', 'Mac and Cheese', 1), photoRow('a', 2)])], error: null });
    const [first] = await loadPosts();
    expect(first.photos.map((photo) => photo.dish)).toEqual([{ name: 'Achiote Chicken', score: 4 }, { name: 'Mac and Cheese', score: 1 }, null]);
  });

  it('shows the dish without a score when its author did not rate it', async () => {
    mockListResult.mockResolvedValue({ data: [dishPost('a', 'alice', [dishPhoto('a', 0, 'dish-1', 'Achiote Chicken', null)])], error: null });
    const [first] = await loadPosts();
    expect(first.photos[0].dish).toEqual({ name: 'Achiote Chicken', score: null });
  });

  it("shows free text as the photo's dish with the score saved on the photo", async () => {
    mockListResult.mockResolvedValue({ data: [dishPost('a', 'alice', [photoRow('a', 0, { dish_text: 'Grandma’s soup', dish_text_score: 4 }), photoRow('a', 1, { dish_text: 'Mystery taco' }), photoRow('a', 2)])], error: null });
    const [first] = await loadPosts();
    expect(first.photos.map((photo) => photo.dish)).toEqual([{ name: 'Grandma’s soup', score: 4 }, { name: 'Mystery taco', score: null }, null]);
  });

  // Review of #56: the feed must not fail when ratings cannot be read, so it never reads them.
  it('loads the feed without reading the ratings table', async () => {
    mockListResult.mockResolvedValue({ data: [dishPost('a', 'alice', [dishPhoto('a', 0, 'dish-1', 'Achiote Chicken', 4)])], error: null });
    await expect(loadPosts()).resolves.toHaveLength(1);
    expect(queryCalls('from')).toEqual([['posts']]);
  });
});

describe('loadPost', () => {
  it('returns null for a missing post without requesting photo links', async () => {
    await expect(loadPost('missing')).resolves.toBeNull();
    expect(queryCalls('eq')).toEqual([['id', 'missing']]);
    expect(mockCreateSignedUrls).not.toHaveBeenCalled();
  });

  it('returns the post with one-hour photo links for all its photos', async () => {
    mockMaybeSingle.mockResolvedValue({ data: row('one', [photoRow('one', 0), photoRow('one', 1)]), error: null });
    mockCreateSignedUrls.mockResolvedValue({ data: [{ signedUrl: 'https://photos/one' }, { signedUrl: 'https://photos/one-1' }], error: null });
    await expect(loadPost('one')).resolves.toEqual({
      ...withoutPhotos, id: 'one', photo_path: 'user-1/one.jpg',
      photos: [{ id: 'one', imageUrl: 'https://photos/one', dish: null }, { id: 'one-1', imageUrl: 'https://photos/one-1', dish: null }],
    });
    expect(mockCreateSignedUrls).toHaveBeenCalledWith(['user-1/one.jpg', 'user-1/one-1.jpg'], 3600);
  });

  it("returns each photo's dish with the score saved on it", async () => {
    mockMaybeSingle.mockResolvedValue({ data: dishPost('one', 'alice', [dishPhoto('one', 0, 'dish-1', 'Achiote Chicken', 5)]), error: null });
    expect((await loadPost('one'))?.photos[0].dish).toEqual({ name: 'Achiote Chicken', score: 5 });
  });

  it('throws when the query fails', async () => {
    const queryError = { message: 'permission denied' };
    mockMaybeSingle.mockResolvedValue({ data: null, error: queryError });
    await expect(loadPost('one')).rejects.toBe(queryError);
  });

  it('throws when the photo links cannot be created', async () => {
    const photoError = { message: 'storage unavailable' };
    mockMaybeSingle.mockResolvedValue({ data: row('one'), error: null });
    mockCreateSignedUrls.mockResolvedValue({ data: null, error: photoError });
    await expect(loadPost('one')).rejects.toBe(photoError);
  });
});

describe('updateCaption', () => {
  it("saves the trimmed caption on the member's own post", async () => {
    mockMaybeSingle.mockResolvedValue({ data: { caption: 'Better pasta' }, error: null });
    await expect(updateCaption('post-1', '  Better pasta ')).resolves.toBe('Better pasta');
    expect(queryCalls('update')).toEqual([[{ caption: 'Better pasta' }]]);
    expect(queryCalls('eq')).toEqual([['id', 'post-1']]);
  });

  it('rejects a caption over the limit without calling the database', async () => {
    await expect(updateCaption('post-1', 'x'.repeat(CAPTION_MAX + 1))).rejects.toThrow('up to 280 characters');
    expect(queryCalls('update')).toEqual([]);
  });

  it("says so when the post is not the member's own", async () => {
    await expect(updateCaption('post-1', 'Mine now')).rejects.toThrow('only edit your own posts');
  });

  it('passes database errors through', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: new Error('offline') });
    await expect(updateCaption('post-1', 'Hi')).rejects.toThrow('offline');
  });
});

describe('deletePost', () => {
  const photos = { data: [{ photo_path: 'user-1/post-1.jpg' }, { photo_path: 'user-1/photo-1.jpg' }], error: null };

  it('deletes the post, then its photo files, and tells subscribed feeds', async () => {
    mockListResult.mockResolvedValueOnce(photos).mockResolvedValueOnce({ data: [{ id: 'post-1' }], error: null });
    mockRemove.mockResolvedValue({ data: [{ name: 'user-1/post-1.jpg' }, { name: 'user-1/photo-1.jpg' }], error: null });
    const deleted = jest.fn();
    const stop = onPostDeleted(deleted);
    await expect(deletePost('post-1')).resolves.toEqual({ photosRemoved: true });
    stop();
    expect(queryCalls('delete')).toHaveLength(1);
    expect(mockRemove).toHaveBeenCalledWith(['user-1/post-1.jpg', 'user-1/photo-1.jpg']);
    expect(deleted).toHaveBeenCalledWith('post-1');
  });

  it('reports a failed photo delete without failing, since the post is already gone', async () => {
    mockListResult.mockResolvedValueOnce(photos).mockResolvedValueOnce({ data: [{ id: 'post-1' }], error: null });
    mockRemove.mockResolvedValue({ error: new Error('storage down') });
    await expect(deletePost('post-1')).resolves.toEqual({ photosRemoved: false });
  });

  it('reports photos that storage silently skipped, such as files a policy blocked', async () => {
    mockListResult.mockResolvedValueOnce(photos).mockResolvedValueOnce({ data: [{ id: 'post-1' }], error: null });
    mockRemove.mockResolvedValue({ data: [{ name: 'user-1/post-1.jpg' }], error: null });
    await expect(deletePost('post-1')).resolves.toEqual({ photosRemoved: false });
  });

  it("refuses someone else's post and leaves storage alone", async () => {
    mockListResult.mockResolvedValueOnce(photos).mockResolvedValueOnce({ data: [], error: null });
    await expect(deletePost('post-1')).rejects.toThrow('only delete your own posts');
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('passes lookup and delete errors through', async () => {
    mockListResult.mockResolvedValueOnce({ data: null, error: new Error('lookup failed') });
    await expect(deletePost('post-1')).rejects.toThrow('lookup failed');
    mockListResult.mockResolvedValueOnce({ data: [], error: null }).mockResolvedValueOnce({ data: null, error: new Error('delete failed') });
    await expect(deletePost('post-1')).rejects.toThrow('delete failed');
  });

  it('skips storage when the post had no photo rows', async () => {
    mockListResult.mockResolvedValueOnce({ data: [], error: null }).mockResolvedValueOnce({ data: [{ id: 'post-1' }], error: null });
    await expect(deletePost('post-1')).resolves.toEqual({ photosRemoved: true });
    expect(mockRemove).not.toHaveBeenCalled();
  });
});
