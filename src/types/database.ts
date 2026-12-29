export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Generated from Supabase project nkpuuxfgkgjnavzfuyie (setsunan-winter-2027)
  __InternalSupabase: {
    PostgrestVersion: '17.2';
  };
  public: {
    Tables: {
      w27_checkins: {
        Row: {
          display_name: string;
          expires_at: string;
          node_id: string;
          note: string | null;
          open_to_join: boolean;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          display_name: string;
          expires_at: string;
          node_id: string;
          note?: string | null;
          open_to_join?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          display_name?: string;
          expires_at?: string;
          node_id?: string;
          note?: string | null;
          open_to_join?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      w27_checklist_items: {
        Row: {
          category: string;
          due_date: string | null;
          id: string;
          is_done: boolean;
          item_key: string;
          notes: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          category?: string;
          due_date?: string | null;
          id?: string;
          is_done?: boolean;
          item_key: string;
          notes?: string | null;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          category?: string;
          due_date?: string | null;
          id?: string;
          is_done?: boolean;
          item_key?: string;
          notes?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      w27_cohort_messages: {
        Row: {
          author_id: string | null;
          author_name: string;
          body: string;
          created_at: string;
          flight_info: string | null;
          id: string;
          tag: string;
        };
        Insert: {
          author_id?: string | null;
          author_name: string;
          body: string;
          created_at?: string;
          flight_info?: string | null;
          id?: string;
          tag?: string;
        };
        Update: {
          author_id?: string | null;
          author_name?: string;
          body?: string;
          created_at?: string;
          flight_info?: string | null;
          id?: string;
          tag?: string;
        };
        Relationships: [];
      };
      w27_cohort_votes: {
        Row: {
          created_at: string;
          id: string;
          option_key: string;
          poll_key: string;
          voter_id: string;
          voter_name: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          option_key: string;
          poll_key: string;
          voter_id: string;
          voter_name?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          option_key?: string;
          poll_key?: string;
          voter_id?: string;
          voter_name?: string;
        };
        Relationships: [];
      };
      w27_day_notes: {
        Row: {
          created_at: string;
          id: string;
          location: string | null;
          notes: string | null;
          time_slot: string | null;
          title: string;
          trip_day: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          location?: string | null;
          notes?: string | null;
          time_slot?: string | null;
          title: string;
          trip_day: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          location?: string | null;
          notes?: string | null;
          time_slot?: string | null;
          title?: string;
          trip_day?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      w27_expenses: {
        Row: {
          amount_jpy: number;
          category: string;
          created_at: string;
          fx_rate: number;
          id: string;
          notes: string | null;
          payment_method: string;
          spent_date: string | null;
          title: string;
          user_id: string;
        };
        Insert: {
          amount_jpy?: number;
          category?: string;
          created_at?: string;
          fx_rate?: number;
          id?: string;
          notes?: string | null;
          payment_method?: string;
          spent_date?: string | null;
          title: string;
          user_id: string;
        };
        Update: {
          amount_jpy?: number;
          category?: string;
          created_at?: string;
          fx_rate?: number;
          id?: string;
          notes?: string | null;
          payment_method?: string;
          spent_date?: string | null;
          title?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      w27_group_splits: {
        Row: {
          amount_jpy: number;
          created_at: string;
          created_by: string;
          id: string;
          is_settled: boolean;
          notes: string | null;
          paid_by_name: string;
          participants: string[];
          settled_at: string | null;
          settled_by: string | null;
          spent_date: string | null;
          title: string;
        };
        Insert: {
          amount_jpy: number;
          created_at?: string;
          created_by: string;
          id?: string;
          is_settled?: boolean;
          notes?: string | null;
          paid_by_name: string;
          participants: string[];
          settled_at?: string | null;
          settled_by?: string | null;
          spent_date?: string | null;
          title: string;
        };
        Update: {
          amount_jpy?: number;
          created_at?: string;
          created_by?: string;
          id?: string;
          is_settled?: boolean;
          notes?: string | null;
          paid_by_name?: string;
          participants?: string[];
          settled_at?: string | null;
          settled_by?: string | null;
          spent_date?: string | null;
          title?: string;
        };
        Relationships: [];
      };
      w27_memberships: {
        Row: {
          approved_via: string;
          created_at: string;
          user_id: string;
        };
        Insert: {
          approved_via?: string;
          created_at?: string;
          user_id: string;
        };
        Update: {
          approved_via?: string;
          created_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      w27_packing_items: {
        Row: {
          category: string;
          created_at: string;
          id: string;
          is_essential: boolean;
          is_packed: boolean;
          title: string;
          user_id: string;
          weight_g: number;
        };
        Insert: {
          category?: string;
          created_at?: string;
          id?: string;
          is_essential?: boolean;
          is_packed?: boolean;
          title: string;
          user_id: string;
          weight_g?: number;
        };
        Update: {
          category?: string;
          created_at?: string;
          id?: string;
          is_essential?: boolean;
          is_packed?: boolean;
          title?: string;
          user_id?: string;
          weight_g?: number;
        };
        Relationships: [];
      };
      w27_profiles: {
        Row: {
          arrival_flight: string | null;
          arrival_time: string | null;
          avatar_color: string;
          departure_flight: string | null;
          departure_time: string | null;
          display_name: string;
          id: string;
          university: string;
          updated_at: string;
        };
        Insert: {
          arrival_flight?: string | null;
          arrival_time?: string | null;
          avatar_color?: string;
          departure_flight?: string | null;
          departure_time?: string | null;
          display_name?: string;
          id: string;
          university?: string;
          updated_at?: string;
        };
        Update: {
          arrival_flight?: string | null;
          arrival_time?: string | null;
          avatar_color?: string;
          departure_flight?: string | null;
          departure_time?: string | null;
          display_name?: string;
          id?: string;
          university?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      w27_user_private_state: {
        Row: {
          state_json: Json;
          state_version: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          state_json?: Json;
          state_version?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          state_json?: Json;
          state_version?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      w27_is_group_member: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      w27_join_group: {
        Args: { p_code?: string };
        Returns: boolean;
      };
      w27_privacy_audit: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      w27_set_group_split_settled: {
        Args: { p_settled: boolean; p_split_id: string };
        Returns: {
          amount_jpy: number;
          created_at: string;
          created_by: string;
          id: string;
          is_settled: boolean;
          notes: string | null;
          paid_by_name: string;
          participants: string[];
          settled_at: string | null;
          settled_by: string | null;
          spent_date: string | null;
          title: string;
        };
      };
      w27_wipe_my_personal_data: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;

export type ProfileRow = Tables<'w27_profiles'>;
export type ChecklistItemRow = Tables<'w27_checklist_items'>;
export type PackingItemRow = Tables<'w27_packing_items'>;
export type ExpenseRow = Tables<'w27_expenses'>;
export type DayNoteRow = Tables<'w27_day_notes'>;
export type CohortVoteRow = Tables<'w27_cohort_votes'>;
export type CohortMessageRow = Tables<'w27_cohort_messages'>;
export type MembershipRow = Tables<'w27_memberships'>;
export type GroupSplitRow = Tables<'w27_group_splits'>;
export type CheckinRow = Tables<'w27_checkins'>;
export type UserPrivateStateRow = Tables<'w27_user_private_state'>;
