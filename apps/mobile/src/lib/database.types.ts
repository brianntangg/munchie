
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "app_settings": {
                  Row: {
                    "enforce_posting_windows": boolean,"id": boolean,"posting_grace_minutes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "enforce_posting_windows"?: boolean,"id"?: boolean,"posting_grace_minutes"?: number
                  }
                  Update: {
                    "enforce_posting_windows"?: boolean,"id"?: boolean,"posting_grace_minutes"?: number
                  }
                  Relationships: [
                    
                  ]
                },"comments": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"id": string,"post_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"body": string,"created_at"?: string,"id"?: string,"post_id": string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"post_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    }
                  ]
                },"dining_halls": {
                  Row: {
                    "hours": Json | null,"id": string,"menus_updated_at": string | null,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hours"?: Json | null,"id"?: string,"menus_updated_at"?: string | null,"name": string
                  }
                  Update: {
                    "hours"?: Json | null,"id"?: string,"menus_updated_at"?: string | null,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"follows": {
                  Row: {
                    "created_at": string,"followee_id": string,"follower_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"followee_id": string,"follower_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"followee_id"?: string,"follower_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "follows_followee_id_fkey"
      columns: ["followee_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "follows_follower_id_fkey"
      columns: ["follower_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"likes": {
                  Row: {
                    "author_id": string,"created_at": string,"id": string,"post_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"created_at"?: string,"id"?: string,"post_id": string
                  }
                  Update: {
                    "author_id"?: string,"created_at"?: string,"id"?: string,"post_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "likes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "likes_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    }
                  ]
                },"menu_items": {
                  Row: {
                    "category": string | null,"dining_hall_id": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"dining_hall_id": string,"id"?: string,"name": string
                  }
                  Update: {
                    "category"?: string | null,"dining_hall_id"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "menu_items_dining_hall_id_fkey"
      columns: ["dining_hall_id"]
isOneToOne: false
      referencedRelation: "dining_halls"
      referencedColumns: ["id"]
    }
                  ]
                },"post_photos": {
                  Row: {
                    "dining_hall_id": string,"dish_text": string | null,"dish_text_score": number | null,"id": string,"menu_item_id": string | null,"menu_item_score": number | null,"photo_path": string,"post_id": string,"slot": number
                  }
                  ComputedFields: never
                  Insert: {
                    "dining_hall_id": string,"dish_text"?: string | null,"dish_text_score"?: number | null,"id"?: string,"menu_item_id"?: string | null,"menu_item_score"?: number | null,"photo_path": string,"post_id": string,"slot": number
                  }
                  Update: {
                    "dining_hall_id"?: string,"dish_text"?: string | null,"dish_text_score"?: number | null,"id"?: string,"menu_item_id"?: string | null,"menu_item_score"?: number | null,"photo_path"?: string,"post_id"?: string,"slot"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "post_photos_dish_in_hall_fkey"
      columns: ["menu_item_id","dining_hall_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id","dining_hall_id"]
    },{
      foreignKeyName: "post_photos_post_fkey"
      columns: ["post_id","dining_hall_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id","dining_hall_id"]
    }
                  ]
                },"posts": {
                  Row: {
                    "author_id": string,"caption": string,"created_at": string,"dining_hall_id": string,"dish_text": string | null,"dish_text_score": number | null,"id": string,"menu_item_id": string | null,"photo_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"caption"?: string,"created_at"?: string,"dining_hall_id": string,"dish_text"?: string | null,"dish_text_score"?: number | null,"id"?: string,"menu_item_id"?: string | null,"photo_path": string
                  }
                  Update: {
                    "author_id"?: string,"caption"?: string,"created_at"?: string,"dining_hall_id"?: string,"dish_text"?: string | null,"dish_text_score"?: number | null,"id"?: string,"menu_item_id"?: string | null,"photo_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "posts_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "posts_dining_hall_id_fkey"
      columns: ["dining_hall_id"]
isOneToOne: false
      referencedRelation: "dining_halls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "posts_menu_item_in_hall_fkey"
      columns: ["menu_item_id","dining_hall_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id","dining_hall_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "display_name": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "display_name": string,"id": string
                  }
                  Update: {
                    "display_name"?: string,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ratings": {
                  Row: {
                    "author_id": string,"created_at": string,"id": string,"menu_item_id": string,"score": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"created_at"?: string,"id"?: string,"menu_item_id": string,"score": number,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string,"created_at"?: string,"id"?: string,"menu_item_id"?: string,"score"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ratings_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ratings_menu_item_id_fkey"
      columns: ["menu_item_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "comment_id": string | null,"created_at": string,"id": string,"post_id": string | null,"reason": string,"reporter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment_id"?: string | null,"created_at"?: string,"id"?: string,"post_id"?: string | null,"reason": string,"reporter_id"?: string
                  }
                  Update: {
                    "comment_id"?: string | null,"created_at"?: string,"id"?: string,"post_id"?: string | null,"reason"?: string,"reporter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_comment_id_fkey"
      columns: ["comment_id"]
isOneToOne: false
      referencedRelation: "comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "dish_ratings": {
                  Row: {
                    "average": number | null,"dining_hall_id": string | null,"menu_item_id": string | null,"rating_count": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "menu_items_dining_hall_id_fkey"
      columns: ["dining_hall_id"]
isOneToOne: false
      referencedRelation: "dining_halls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ratings_menu_item_id_fkey"
      columns: ["menu_item_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id"]
    }
                  ]
                },"hall_ratings": {
                  Row: {
                    "average": number | null,"dining_hall_id": string | null,"rating_count": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "menu_items_dining_hall_id_fkey"
      columns: ["dining_hall_id"]
isOneToOne: false
      referencedRelation: "dining_halls"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "health":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"is_moderator":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"popular_dishes":
{ Args: { "hall_id": string,"max_results"?: number }; Returns: {
              "category": string,"id": string,"name": string
            }[]
                           },
"stale_uploads":
{ Args: { "max_results"?: number,"min_age_hours"?: number }; Returns: string[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
