export type AppRole = "owner" | "admin" | "editor" | "approver" | "viewer";

export type Database = {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          default_locale: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          default_locale?: string;
        };
        Update: {
          name?: string;
          default_locale?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          organization_id: string;
          full_name: string;
          role: AppRole;
          locale: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          organization_id: string;
          full_name: string;
          role: AppRole;
          locale?: string;
        };
        Update: {
          full_name?: string;
          role?: AppRole;
          locale?: string;
        };
        Relationships: [];
      };
      organization_invites: {
        Row: {
          id: string;
          organization_id: string;
          email: string;
          role: AppRole;
          invited_by: string;
          expires_at: string;
          accepted_at: string | null;
          created_at: string;
        };
        Insert: {
          organization_id: string;
          email: string;
          role: Exclude<AppRole, "owner">;
          token_hash: string;
          invited_by: string;
          expires_at: string;
        };
        Update: {
          accepted_at?: string | null;
        };
        Relationships: [];
      };
      social_accounts: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          status: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      posts: {
        Row: {
          id: string;
          body: string;
          status: string;
          scheduled_at: string | null;
          social_account_id: string | null;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      activity_events: {
        Row: {
          id: string;
          action: string;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      account_metric_snapshots: {
        Row: {
          id: string;
          social_account_id: string;
          captured_at: string;
          engagement: number | null;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      bootstrap_workspace: {
        Args: { org_name: string; full_name: string };
        Returns: string;
      };
      lookup_invite: {
        Args: { token: string };
        Returns: { organization_name: string; role: AppRole }[];
      };
    };
    Enums: {
      app_role: AppRole;
    };
    CompositeTypes: Record<string, never>;
  };
};
