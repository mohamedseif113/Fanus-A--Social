export type AppRole = "owner" | "admin" | "editor" | "approver" | "viewer";

export type BrandProfile = {
  companyName?: string;
  sector?: string;
  description?: string;
  brandVoice?: string;
  targetAudience?: string;
  productsServices?: string;
  defaultHashtags?: string[];
  visualStyle?: string;
};

export type PostFormat = "feed" | "story" | "reel" | "carousel";

export type Database = {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          default_locale: string;
          timezone: string;
          max_social_accounts: number;
          brand_profile: BrandProfile;
          require_approval: boolean;
          auto_publish_approved: boolean;
          weekly_strategy_enabled: boolean;
          weekly_strategy_day: number;
          weekly_report_enabled: boolean;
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
          timezone?: string;
          max_social_accounts?: number;
          brand_profile?: BrandProfile;
          require_approval?: boolean;
          auto_publish_approved?: boolean;
          weekly_strategy_enabled?: boolean;
          weekly_strategy_day?: number;
          weekly_report_enabled?: boolean;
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
          provider: "facebook_page" | "instagram";
          external_id: string;
          name: string;
          username: string | null;
          avatar_url: string | null;
          status: string;
          scopes: string[];
          token_expires_at: string | null;
          metadata: Record<string, unknown>;
          connected_by: string | null;
          slot_index: number | null;
          slot_label: string | null;
          brand_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          organization_id: string;
          provider: "facebook_page" | "instagram";
          external_id: string;
          name: string;
          username?: string | null;
          status?: string;
          scopes?: string[];
          token_expires_at?: string | null;
          metadata?: Record<string, unknown>;
          connected_by?: string | null;
          slot_index?: number | null;
          slot_label?: string | null;
          brand_notes?: string | null;
        };
        Update: {
          name?: string;
          username?: string | null;
          status?: string;
          token_expires_at?: string | null;
          metadata?: Record<string, unknown>;
          slot_index?: number | null;
          slot_label?: string | null;
          brand_notes?: string | null;
        };
        Relationships: [];
      };
      social_account_secrets: {
        Row: { social_account_id: string; access_token_ciphertext: string };
        Insert: { social_account_id: string; access_token_ciphertext: string; key_version?: number; updated_at?: string };
        Update: { access_token_ciphertext: string; updated_at?: string };
        Relationships: [];
      };
      content_drafts: {
        Row: {
          id: string;
          organization_id: string;
          author_id: string;
          title: string | null;
          body: string;
          language: string;
          tone: string | null;
          hashtags: string[];
          status: string;
          source: string;
          platform: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          organization_id: string;
          author_id: string;
          title?: string | null;
          body: string;
          language: string;
          tone?: string | null;
          hashtags?: string[];
          status?: string;
          source?: string;
          platform?: string | null;
        };
        Update: {
          title?: string | null;
          body?: string;
          language?: string;
          tone?: string | null;
          hashtags?: string[];
          status?: string;
          platform?: string | null;
        };
        Relationships: [];
      };
      draft_accounts: {
        Row: { draft_id: string; social_account_id: string };
        Insert: { draft_id: string; social_account_id: string };
        Update: Record<string, never>;
        Relationships: [];
      };
      media_assets: {
        Row: {
          id: string;
          organization_id: string;
          created_by: string | null;
          storage_path: string;
          mime_type: string | null;
          width: number | null;
          height: number | null;
          format: string | null;
          prompt: string | null;
          provider: string | null;
          created_at: string;
        };
        Insert: {
          organization_id: string;
          created_by?: string | null;
          storage_path: string;
          mime_type?: string | null;
          width?: number | null;
          height?: number | null;
          format?: string | null;
          prompt?: string | null;
          provider?: string | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      posts: {
        Row: {
          id: string;
          organization_id: string;
          social_account_id: string | null;
          draft_id: string | null;
          body: string;
          status: string;
          post_format: PostFormat;
          scheduled_at: string | null;
          published_at: string | null;
          external_post_id: string | null;
          failure_reason: string | null;
          failure_code: string | null;
          created_by: string | null;
          approved_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          organization_id: string;
          social_account_id?: string | null;
          draft_id?: string | null;
          body: string;
          status?: string;
          post_format?: PostFormat;
          scheduled_at?: string | null;
          created_by?: string | null;
          approved_by?: string | null;
        };
        Update: {
          body?: string;
          status?: string;
          post_format?: PostFormat;
          scheduled_at?: string | null;
          published_at?: string | null;
          external_post_id?: string | null;
          failure_reason?: string | null;
          failure_code?: string | null;
          approved_by?: string | null;
          social_account_id?: string | null;
        };
        Relationships: [];
      };
      post_media: {
        Row: { post_id: string; media_asset_id: string; position: number };
        Insert: { post_id: string; media_asset_id: string; position: number };
        Update: Record<string, never>;
        Relationships: [];
      };
      publish_jobs: {
        Row: {
          id: string;
          post_id: string;
          social_account_id: string;
          status: string;
          attempt_count: number;
          max_attempts: number;
          next_retry_at: string | null;
          last_error: string | null;
          started_at: string | null;
          finished_at: string | null;
          created_at: string;
        };
        Insert: {
          post_id: string;
          social_account_id: string;
          status?: string;
          next_retry_at?: string | null;
        };
        Update: {
          status?: string;
          attempt_count?: number;
          next_retry_at?: string | null;
          last_error?: string | null;
          started_at?: string | null;
          finished_at?: string | null;
        };
        Relationships: [];
      };
      publish_job_steps: {
        Row: {
          id: string;
          job_id: string;
          step: string;
          status: string;
          provider_ref: string | null;
          error: string | null;
          created_at: string;
        };
        Insert: {
          job_id: string;
          step: string;
          status: string;
          provider_ref?: string | null;
          error?: string | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      oauth_states: {
        Row: { id: string; organization_id: string; user_id: string; locale: string; state_hash: string; expires_at: string };
        Insert: { organization_id: string; user_id: string; locale: string; state_hash: string; expires_at: string };
        Update: Record<string, never>;
        Relationships: [];
      };
      oauth_handoffs: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          payload_ciphertext: string;
          expires_at: string;
        };
        Insert: { organization_id: string; user_id: string; payload_ciphertext: string; expires_at: string };
        Update: Record<string, never>;
        Relationships: [];
      };
      meta_user_tokens: {
        Row: { id: string; organization_id: string; access_token_ciphertext: string; expires_at: string | null };
        Insert: {
          organization_id: string;
          connected_by?: string | null;
          access_token_ciphertext: string;
          expires_at?: string | null;
          updated_at?: string;
        };
        Update: { access_token_ciphertext?: string; expires_at?: string | null; updated_at?: string };
        Relationships: [];
      };
      conversations: {
        Row: {
          id: string;
          organization_id: string;
          social_account_id: string;
          external_thread_id: string;
          channel: string;
          participant_name: string | null;
          participant_external_id: string | null;
          status: string;
          assignee_id: string | null;
          last_message_at: string | null;
        };
        Insert: {
          organization_id: string;
          social_account_id: string;
          external_thread_id: string;
          channel: string;
          participant_name?: string | null;
          participant_external_id?: string | null;
          status?: string;
          last_message_at?: string | null;
        };
        Update: {
          status?: string;
          assignee_id?: string | null;
          last_message_at?: string | null;
          participant_external_id?: string | null;
          participant_name?: string | null;
        };
        Relationships: [];
      };
      conversation_messages: {
        Row: {
          id: string;
          organization_id: string;
          conversation_id: string;
          direction: string;
          body: string;
          external_message_id: string | null;
          created_at: string;
        };
        Insert: {
          organization_id: string;
          conversation_id: string;
          direction: string;
          body: string;
          external_message_id?: string | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      social_comments: {
        Row: {
          id: string;
          organization_id: string;
          social_account_id: string;
          external_comment_id: string;
          author_name: string | null;
          body: string;
          created_at: string;
        };
        Insert: {
          organization_id: string;
          social_account_id: string;
          external_comment_id: string;
          author_name?: string | null;
          body: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      automation_rules: {
        Row: {
          id: string;
          organization_id: string;
          social_account_id: string | null;
          name: string;
          enabled: boolean;
          trigger_kind: string;
          keywords: string[];
          reply_text: string;
          send_private_reply: boolean;
          capture_lead: boolean;
        };
        Insert: {
          organization_id: string;
          social_account_id?: string | null;
          name: string;
          enabled?: boolean;
          trigger_kind: string;
          keywords: string[];
          reply_text: string;
          send_private_reply?: boolean;
          capture_lead?: boolean;
          created_by?: string | null;
        };
        Update: { enabled?: boolean; reply_text?: string; keywords?: string[] };
        Relationships: [];
      };
      automation_executions: {
        Row: { id: string; organization_id: string; rule_id: string; source_external_id: string; status: string; error: string | null; created_at: string };
        Insert: {
          organization_id: string;
          rule_id: string;
          source_external_id: string;
          status: string;
          error?: string | null;
        };
        Update: { status?: string; error?: string | null };
        Relationships: [];
      };
      leads: {
        Row: { id: string; organization_id: string; name: string | null; contact: string | null; source: string; note: string | null; created_at: string };
        Insert: {
          organization_id: string;
          conversation_id?: string | null;
          name?: string | null;
          contact?: string | null;
          source: string;
          note?: string | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      webhook_events: {
        Row: { id: string; provider: string; external_id: string };
        Insert: { provider: string; external_id: string };
        Update: Record<string, never>;
        Relationships: [];
      };
      ai_generations: {
        Row: { id: string; user_id: string | null; kind: string; status: string; error: string | null; created_at: string };
        Insert: {
          organization_id: string;
          user_id?: string | null;
          kind: string;
          model?: string | null;
          status: string;
          error?: string | null;
          input_tokens?: number | null;
          output_tokens?: number | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      post_metric_snapshots: {
        Row: {
          id: string;
          post_id: string;
          social_account_id: string;
          captured_at: string;
          reach: number | null;
          impressions: number | null;
          views: number | null;
          engagement: number | null;
          likes: number | null;
          comments: number | null;
          shares: number | null;
          saves: number | null;
          raw: Record<string, unknown> | null;
        };
        Insert: {
          post_id: string;
          social_account_id: string;
          reach?: number | null;
          impressions?: number | null;
          views?: number | null;
          engagement?: number | null;
          likes?: number | null;
          comments?: number | null;
          shares?: number | null;
          saves?: number | null;
          raw?: Record<string, unknown> | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      account_metric_snapshots: {
        Row: {
          id: string;
          social_account_id: string;
          captured_at: string;
          followers: number | null;
          reach: number | null;
          impressions: number | null;
          views: number | null;
          engagement: number | null;
        };
        Insert: {
          social_account_id: string;
          followers?: number | null;
          reach?: number | null;
          impressions?: number | null;
          views?: number | null;
          engagement?: number | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      activity_events: {
        Row: { id: string; action: string; created_at: string };
        Insert: { organization_id: string; actor_id?: string | null; action: string; entity_type: string; entity_id?: string | null };
        Update: Record<string, never>;
        Relationships: [];
      };
      marketing_strategies: {
        Row: {
          id: string;
          organization_id: string;
          week_start: string;
          prompt: string;
          status: "draft" | "approved" | "rejected" | "applied";
          summary: string;
          rationale: string;
          performance_context: Record<string, unknown>;
          model: string | null;
          created_by: string | null;
          approved_by: string | null;
          approved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          organization_id: string;
          week_start: string;
          prompt: string;
          status?: "draft" | "approved" | "rejected" | "applied";
          summary?: string;
          rationale?: string;
          performance_context?: Record<string, unknown>;
          model?: string | null;
          created_by?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
        };
        Update: {
          status?: "draft" | "approved" | "rejected" | "applied";
          summary?: string;
          rationale?: string;
          approved_by?: string | null;
          approved_at?: string | null;
        };
        Relationships: [];
      };
      strategy_items: {
        Row: {
          id: string;
          strategy_id: string;
          organization_id: string;
          social_account_id: string | null;
          day_of_week: number;
          scheduled_for: string;
          platform: "facebook_page" | "instagram";
          format: PostFormat;
          topic: string;
          caption: string;
          hashtags: string[];
          creative_brief: string;
          image_prompt: string;
          media_asset_id: string | null;
          draft_id: string | null;
          post_id: string | null;
          status: "proposed" | "approved" | "rejected" | "scheduled";
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          strategy_id: string;
          organization_id: string;
          social_account_id?: string | null;
          day_of_week: number;
          scheduled_for: string;
          platform: "facebook_page" | "instagram";
          format?: PostFormat;
          topic: string;
          caption: string;
          hashtags?: string[];
          creative_brief?: string;
          image_prompt?: string;
          media_asset_id?: string | null;
          draft_id?: string | null;
          post_id?: string | null;
          status?: "proposed" | "approved" | "rejected" | "scheduled";
          position?: number;
        };
        Update: {
          social_account_id?: string | null;
          scheduled_for?: string;
          platform?: "facebook_page" | "instagram";
          format?: PostFormat;
          topic?: string;
          caption?: string;
          hashtags?: string[];
          creative_brief?: string;
          image_prompt?: string;
          media_asset_id?: string | null;
          draft_id?: string | null;
          post_id?: string | null;
          status?: "proposed" | "approved" | "rejected" | "scheduled";
        };
        Relationships: [];
      };
      performance_reports: {
        Row: {
          id: string;
          organization_id: string;
          period_kind: "weekly" | "monthly";
          period_start: string;
          period_end: string;
          metrics: Record<string, unknown>;
          highlights: Record<string, unknown>;
          summary_text: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          organization_id: string;
          period_kind: "weekly" | "monthly";
          period_start: string;
          period_end: string;
          metrics: Record<string, unknown>;
          highlights: Record<string, unknown>;
          summary_text?: string;
          created_by?: string | null;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      workspace_notifications: {
        Row: {
          id: string;
          organization_id: string;
          kind: "publish_failed" | "publish_succeeded" | "strategy_ready" | "report_ready" | "account_error";
          title: string;
          body: string;
          entity_type: string | null;
          entity_id: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          organization_id: string;
          kind: "publish_failed" | "publish_succeeded" | "strategy_ready" | "report_ready" | "account_error";
          title: string;
          body: string;
          entity_type?: string | null;
          entity_id?: string | null;
          read_at?: string | null;
        };
        Update: { read_at?: string | null };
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
