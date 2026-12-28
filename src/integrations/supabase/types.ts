export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      active_sessions: {
        Row: {
          created_at: string
          device_label: string | null
          session_key: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          device_label?: string | null
          session_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_label?: string | null
          session_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_settings: {
        Row: {
          currency_code: string
          currency_decimals: number
          currency_symbol: string
          daily_offer: string | null
          id: number
          low_stock_fixed: number
          low_stock_mode: string
          low_stock_percent: number
          store_name: string
          theme_custom: Json | null
          theme_preset: string
          visibility_min_stock: number
          visibility_use_min_stock: boolean
          visibility_use_whitelist: boolean
          whatsapp_number: string
        }
        Insert: {
          currency_code?: string
          currency_decimals?: number
          currency_symbol?: string
          daily_offer?: string | null
          id?: number
          low_stock_fixed?: number
          low_stock_mode?: string
          low_stock_percent?: number
          store_name?: string
          theme_custom?: Json | null
          theme_preset?: string
          visibility_min_stock?: number
          visibility_use_min_stock?: boolean
          visibility_use_whitelist?: boolean
          whatsapp_number?: string
        }
        Update: {
          currency_code?: string
          currency_decimals?: number
          currency_symbol?: string
          daily_offer?: string | null
          id?: number
          low_stock_fixed?: number
          low_stock_mode?: string
          low_stock_percent?: number
          store_name?: string
          theme_custom?: Json | null
          theme_preset?: string
          visibility_min_stock?: number
          visibility_use_min_stock?: boolean
          visibility_use_whitelist?: boolean
          whatsapp_number?: string
        }
        Relationships: []
      }
      admin_settings_private: {
        Row: {
          backup_frequency_hours: number
          backup_max_points: number
          id: number
          subscription_owner_email: string | null
          subscription_owner_name: string | null
          subscription_plan: string | null
          system_config: Json
          workspace_name: string | null
        }
        Insert: {
          backup_frequency_hours?: number
          backup_max_points?: number
          id?: number
          subscription_owner_email?: string | null
          subscription_owner_name?: string | null
          subscription_plan?: string | null
          system_config?: Json
          workspace_name?: string | null
        }
        Update: {
          backup_frequency_hours?: number
          backup_max_points?: number
          id?: number
          subscription_owner_email?: string | null
          subscription_owner_name?: string | null
          subscription_plan?: string | null
          system_config?: Json
          workspace_name?: string | null
        }
        Relationships: []
      }
      ai_action_cards: {
        Row: {
          actions: Json
          calculation: string
          card_day: string
          card_key: string
          category: string
          confidence: number
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          entity_id: string | null
          entity_name: string | null
          entity_type: string | null
          expected_impact: string
          id: string
          organization_id: string
          origin: string
          severity: string
          snapshot_id: string | null
          source_metrics: Json
          status: string
          title: string
          updated_at: string
          why: string
        }
        Insert: {
          actions?: Json
          calculation: string
          card_day?: string
          card_key: string
          category: string
          confidence?: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          entity_id?: string | null
          entity_name?: string | null
          entity_type?: string | null
          expected_impact: string
          id?: string
          organization_id?: string
          origin?: string
          severity?: string
          snapshot_id?: string | null
          source_metrics?: Json
          status?: string
          title: string
          updated_at?: string
          why: string
        }
        Update: {
          actions?: Json
          calculation?: string
          card_day?: string
          card_key?: string
          category?: string
          confidence?: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          entity_id?: string | null
          entity_name?: string | null
          entity_type?: string | null
          expected_impact?: string
          id?: string
          organization_id?: string
          origin?: string
          severity?: string
          snapshot_id?: string | null
          source_metrics?: Json
          status?: string
          title?: string
          updated_at?: string
          why?: string
        }
        Relationships: []
      }
      ai_alerts: {
        Row: {
          body: string | null
          created_at: string
          id: string
          meta: Json | null
          organization_id: string
          resolved_at: string | null
          severity: string
          title: string
          type: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          meta?: Json | null
          organization_id?: string
          resolved_at?: string | null
          severity?: string
          title: string
          type: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          meta?: Json | null
          organization_id?: string
          resolved_at?: string | null
          severity?: string
          title?: string
          type?: string
        }
        Relationships: []
      }
      ai_assistant_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          organization_id: string
          role: string
          user_id: string | null
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          organization_id?: string
          role: string
          user_id?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          organization_id?: string
          role?: string
          user_id?: string | null
        }
        Relationships: []
      }
      ai_cashiers_snapshot: {
        Row: {
          balance: number
          batch_id: string | null
          cashier_code: string
          cashier_name: string | null
          cashier_type: string | null
          created_at: string
          id: string
          movement_date: string
          organization_id: string
          pending: number
          received: number
          reference: string
          sent: number
          snapshot_date: string
          variance: number
        }
        Insert: {
          balance?: number
          batch_id?: string | null
          cashier_code: string
          cashier_name?: string | null
          cashier_type?: string | null
          created_at?: string
          id?: string
          movement_date?: string
          organization_id?: string
          pending?: number
          received?: number
          reference?: string
          sent?: number
          snapshot_date?: string
          variance?: number
        }
        Update: {
          balance?: number
          batch_id?: string | null
          cashier_code?: string
          cashier_name?: string | null
          cashier_type?: string | null
          created_at?: string
          id?: string
          movement_date?: string
          organization_id?: string
          pending?: number
          received?: number
          reference?: string
          sent?: number
          snapshot_date?: string
          variance?: number
        }
        Relationships: []
      }
      ai_customer_receivables_snapshot: {
        Row: {
          amount: number
          batch_id: string | null
          created_at: string
          customer_code: string
          customer_name: string | null
          due_date: string | null
          id: string
          invoice_ref: string
          organization_id: string
          snapshot_date: string
        }
        Insert: {
          amount?: number
          batch_id?: string | null
          created_at?: string
          customer_code: string
          customer_name?: string | null
          due_date?: string | null
          id?: string
          invoice_ref?: string
          organization_id?: string
          snapshot_date?: string
        }
        Update: {
          amount?: number
          batch_id?: string | null
          created_at?: string
          customer_code?: string
          customer_name?: string | null
          due_date?: string | null
          id?: string
          invoice_ref?: string
          organization_id?: string
          snapshot_date?: string
        }
        Relationships: []
      }
      ai_customers_snapshot: {
        Row: {
          batch_id: string
          city: string | null
          code: string
          created_at: string
          id: string
          name: string | null
          organization_id: string
          phone: string | null
          tier: string | null
        }
        Insert: {
          batch_id: string
          city?: string | null
          code: string
          created_at?: string
          id?: string
          name?: string | null
          organization_id?: string
          phone?: string | null
          tier?: string | null
        }
        Update: {
          batch_id?: string
          city?: string | null
          code?: string
          created_at?: string
          id?: string
          name?: string | null
          organization_id?: string
          phone?: string | null
          tier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_customers_snapshot_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ai_sync_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_products_snapshot: {
        Row: {
          batch_id: string
          category: string | null
          cost: number | null
          created_at: string
          id: string
          name: string | null
          organization_id: string
          price: number | null
          sku: string
          unit: string | null
        }
        Insert: {
          batch_id: string
          category?: string | null
          cost?: number | null
          created_at?: string
          id?: string
          name?: string | null
          organization_id?: string
          price?: number | null
          sku: string
          unit?: string | null
        }
        Update: {
          batch_id?: string
          category?: string | null
          cost?: number | null
          created_at?: string
          id?: string
          name?: string | null
          organization_id?: string
          price?: number | null
          sku?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_products_snapshot_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ai_sync_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_purchases_snapshot: {
        Row: {
          batch_id: string
          cost: number | null
          created_at: string
          id: string
          organization_id: string
          purchase_date: string
          quantity: number | null
          sku: string
          supplier_code: string
          total: number | null
        }
        Insert: {
          batch_id: string
          cost?: number | null
          created_at?: string
          id?: string
          organization_id?: string
          purchase_date?: string
          quantity?: number | null
          sku: string
          supplier_code?: string
          total?: number | null
        }
        Update: {
          batch_id?: string
          cost?: number | null
          created_at?: string
          id?: string
          organization_id?: string
          purchase_date?: string
          quantity?: number | null
          sku?: string
          supplier_code?: string
          total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_purchases_snapshot_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ai_sync_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_quotas: {
        Row: {
          created_at: string
          daily_cost_limit: number
          enabled: boolean
          monthly_cost_limit: number
          organization_id: string
          per_request_token_limit: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          daily_cost_limit?: number
          enabled?: boolean
          monthly_cost_limit?: number
          organization_id?: string
          per_request_token_limit?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          daily_cost_limit?: number
          enabled?: boolean
          monthly_cost_limit?: number
          organization_id?: string
          per_request_token_limit?: number
          updated_at?: string
        }
        Relationships: []
      }
      ai_refresh_state: {
        Row: {
          created_at: string
          dirty: boolean
          dirty_since: string | null
          id: boolean
          last_rows: number | null
          last_run_at: string | null
          last_source: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          dirty?: boolean
          dirty_since?: string | null
          id?: boolean
          last_rows?: number | null
          last_run_at?: string | null
          last_source?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          dirty?: boolean
          dirty_since?: string | null
          id?: boolean
          last_rows?: number | null
          last_run_at?: string | null
          last_source?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      ai_sales_snapshot: {
        Row: {
          batch_id: string
          created_at: string
          customer_code: string
          id: string
          organization_id: string
          quantity: number | null
          revenue: number | null
          sale_date: string
          sku: string
        }
        Insert: {
          batch_id: string
          created_at?: string
          customer_code?: string
          id?: string
          organization_id?: string
          quantity?: number | null
          revenue?: number | null
          sale_date: string
          sku: string
        }
        Update: {
          batch_id?: string
          created_at?: string
          customer_code?: string
          id?: string
          organization_id?: string
          quantity?: number | null
          revenue?: number | null
          sale_date?: string
          sku?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_sales_snapshot_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ai_sync_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_stock_movements_snapshot: {
        Row: {
          balance: number | null
          batch_id: string
          created_at: string
          id: string
          movement_date: string
          movement_type: string
          organization_id: string
          qty_in: number | null
          qty_out: number | null
          reference: string
          sku: string
          warehouse: string | null
        }
        Insert: {
          balance?: number | null
          batch_id: string
          created_at?: string
          id?: string
          movement_date?: string
          movement_type?: string
          organization_id?: string
          qty_in?: number | null
          qty_out?: number | null
          reference?: string
          sku: string
          warehouse?: string | null
        }
        Update: {
          balance?: number | null
          batch_id?: string
          created_at?: string
          id?: string
          movement_date?: string
          movement_type?: string
          organization_id?: string
          qty_in?: number | null
          qty_out?: number | null
          reference?: string
          sku?: string
          warehouse?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_stock_movements_snapshot_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ai_sync_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_stock_snapshot: {
        Row: {
          batch_id: string
          created_at: string
          id: string
          organization_id: string
          quantity: number | null
          sku: string
          snapshot_date: string | null
          warehouse: string
        }
        Insert: {
          batch_id: string
          created_at?: string
          id?: string
          organization_id?: string
          quantity?: number | null
          sku: string
          snapshot_date?: string | null
          warehouse?: string
        }
        Update: {
          batch_id?: string
          created_at?: string
          id?: string
          organization_id?: string
          quantity?: number | null
          sku?: string
          snapshot_date?: string | null
          warehouse?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_stock_snapshot_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ai_sync_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_supplier_obligations_snapshot: {
        Row: {
          amount: number
          batch_id: string | null
          created_at: string
          due_date: string | null
          id: string
          invoice_ref: string
          organization_id: string
          snapshot_date: string
          supplier_code: string
          supplier_name: string | null
        }
        Insert: {
          amount?: number
          batch_id?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          invoice_ref?: string
          organization_id?: string
          snapshot_date?: string
          supplier_code: string
          supplier_name?: string | null
        }
        Update: {
          amount?: number
          batch_id?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          invoice_ref?: string
          organization_id?: string
          snapshot_date?: string
          supplier_code?: string
          supplier_name?: string | null
        }
        Relationships: []
      }
      ai_sync_batches: {
        Row: {
          created_at: string
          data_type: string
          id: string
          notes: string | null
          organization_id: string
          period_end: string | null
          period_start: string | null
          rows_count: number | null
          source: string
          source_kind: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          data_type: string
          id?: string
          notes?: string | null
          organization_id?: string
          period_end?: string | null
          period_start?: string | null
          rows_count?: number | null
          source?: string
          source_kind?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          data_type?: string
          id?: string
          notes?: string | null
          organization_id?: string
          period_end?: string | null
          period_start?: string | null
          rows_count?: number | null
          source?: string
          source_kind?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      ai_tasks: {
        Row: {
          assigned_to: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          meta: Json | null
          organization_id: string
          priority: string
          source: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          meta?: Json | null
          organization_id?: string
          priority?: string
          source?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          meta?: Json | null
          organization_id?: string
          priority?: string
          source?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_usage_ledger: {
        Row: {
          created_at: string
          estimated_cost: number
          execution_time_ms: number
          feature: string
          input_tokens: number
          ledger_id: string
          model_name: string
          organization_id: string
          output_tokens: number
          request_id: string
          routing_tier: string
          status: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          estimated_cost?: number
          execution_time_ms?: number
          feature?: string
          input_tokens?: number
          ledger_id?: string
          model_name: string
          organization_id?: string
          output_tokens?: number
          request_id: string
          routing_tier?: string
          status?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          estimated_cost?: number
          execution_time_ms?: number
          feature?: string
          input_tokens?: number
          ledger_id?: string
          model_name?: string
          organization_id?: string
          output_tokens?: number
          request_id?: string
          routing_tier?: string
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          ip_address: string | null
          meta: Json | null
          new_value: Json | null
          old_value: Json | null
          organization_id: string
          user_agent: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          ip_address?: string | null
          meta?: Json | null
          new_value?: Json | null
          old_value?: Json | null
          organization_id?: string
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          ip_address?: string | null
          meta?: Json | null
          new_value?: Json | null
          old_value?: Json | null
          organization_id?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          id: string
          image_url: string | null
          name: string
          organization_id: string
          parent_id: string | null
          sort_order: number
        }
        Insert: {
          created_at?: string
          id?: string
          image_url?: string | null
          name: string
          organization_id?: string
          parent_id?: string | null
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string | null
          name?: string
          organization_id?: string
          parent_id?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      dev_ai_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity: string | null
          entity_id: string | null
          id: string
          meta: Json | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          meta?: Json | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity?: string | null
          entity_id?: string | null
          id?: string
          meta?: Json | null
        }
        Relationships: []
      }
      dev_ai_conversations: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      dev_ai_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          meta: Json | null
          role: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          meta?: Json | null
          role: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          meta?: Json | null
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "dev_ai_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "dev_ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      dev_ai_patches: {
        Row: {
          category: string | null
          commit_sha: string | null
          conversation_id: string | null
          created_at: string
          created_by: string
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          description: string | null
          diff: string | null
          execution_mode: string
          files_changes: Json
          files_touched: Json
          github_branch: string | null
          github_pr_number: number | null
          github_pr_url: string | null
          id: string
          preflight_at: string | null
          preflight_status: string
          risk_level: string
          safety_report: Json | null
          status: string
          test_results: Json | null
          tests_output: string | null
          tests_status: string | null
          title: string
          updated_at: string
        }
        Insert: {
          category?: string | null
          commit_sha?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          description?: string | null
          diff?: string | null
          execution_mode?: string
          files_changes?: Json
          files_touched?: Json
          github_branch?: string | null
          github_pr_number?: number | null
          github_pr_url?: string | null
          id?: string
          preflight_at?: string | null
          preflight_status?: string
          risk_level?: string
          safety_report?: Json | null
          status?: string
          test_results?: Json | null
          tests_output?: string | null
          tests_status?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          commit_sha?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          description?: string | null
          diff?: string | null
          execution_mode?: string
          files_changes?: Json
          files_touched?: Json
          github_branch?: string | null
          github_pr_number?: number | null
          github_pr_url?: string | null
          id?: string
          preflight_at?: string | null
          preflight_status?: string
          risk_level?: string
          safety_report?: Json | null
          status?: string
          test_results?: Json | null
          tests_output?: string | null
          tests_status?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dev_ai_patches_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "dev_ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      dev_ai_settings: {
        Row: {
          auto_run_tests: boolean
          github_default_branch: string | null
          github_owner: string | null
          github_repo: string | null
          id: number
          require_approval: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          auto_run_tests?: boolean
          github_default_branch?: string | null
          github_owner?: string | null
          github_repo?: string | null
          id?: number
          require_approval?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          auto_run_tests?: boolean
          github_default_branch?: string | null
          github_owner?: string | null
          github_repo?: string | null
          id?: number
          require_approval?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      device_change_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_reason: string | null
          device_id: string
          device_label: string | null
          id: string
          status: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          device_id: string
          device_label?: string | null
          id?: string
          status?: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_reason?: string | null
          device_id?: string
          device_label?: string | null
          id?: string
          status?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      error_logs: {
        Row: {
          created_at: string
          id: string
          level: string
          message: string
          meta: Json | null
          organization_id: string
          resolved: boolean
          source: string
          stack: string | null
          url: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          level?: string
          message: string
          meta?: Json | null
          organization_id?: string
          resolved?: boolean
          source?: string
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          level?: string
          message?: string
          meta?: Json | null
          organization_id?: string
          resolved?: boolean
          source?: string
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      financial_data_files: {
        Row: {
          analysis_status: string
          archived_at: string | null
          batch_id: string | null
          created_at: string
          file_name: string
          file_type: string
          id: string
          imported_at: string
          kind: string
          notes: string | null
          organization_id: string
          rows_extracted: number
          rows_failed: number
          source: string
          updated_at: string
          uploaded_by: string | null
        }
        Insert: {
          analysis_status?: string
          archived_at?: string | null
          batch_id?: string | null
          created_at?: string
          file_name: string
          file_type?: string
          id?: string
          imported_at?: string
          kind: string
          notes?: string | null
          organization_id?: string
          rows_extracted?: number
          rows_failed?: number
          source?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          analysis_status?: string
          archived_at?: string | null
          batch_id?: string | null
          created_at?: string
          file_name?: string
          file_type?: string
          id?: string
          imported_at?: string
          kind?: string
          notes?: string | null
          organization_id?: string
          rows_extracted?: number
          rows_failed?: number
          source?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_data_files_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ai_sync_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      idempotency_records: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          idempotency_key: string
          operation_type: string
          organization_id: string
          request_hash: string
          response_reference: string | null
          status: string
        }
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          idempotency_key: string
          operation_type: string
          organization_id?: string
          request_hash: string
          response_reference?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          idempotency_key?: string
          operation_type?: string
          organization_id?: string
          request_hash?: string
          response_reference?: string | null
          status?: string
        }
        Relationships: []
      }
      import_field_mappings: {
        Row: {
          created_at: string
          created_by: string | null
          field: string
          header_key: string
          header_sample: string | null
          hits: number
          id: string
          organization_id: string
          target_table: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          field: string
          header_key: string
          header_sample?: string | null
          hits?: number
          id?: string
          organization_id?: string
          target_table: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          field?: string
          header_key?: string
          header_sample?: string | null
          hits?: number
          id?: string
          organization_id?: string
          target_table?: string
          updated_at?: string
        }
        Relationships: []
      }
      import_job_rows: {
        Row: {
          created_at: string
          id: number
          job_id: string
          kind: string
          organization_id: string
          raw: Json | null
          reason: string
          row_index: number
        }
        Insert: {
          created_at?: string
          id?: number
          job_id: string
          kind: string
          organization_id?: string
          raw?: Json | null
          reason: string
          row_index: number
        }
        Update: {
          created_at?: string
          id?: number
          job_id?: string
          kind?: string
          organization_id?: string
          raw?: Json | null
          reason?: string
          row_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "import_job_rows_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "import_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      import_jobs: {
        Row: {
          cancelled_at: string | null
          chunk_size: number
          created_at: string
          delete_missing: boolean
          duration_ms: number | null
          error_summary: string | null
          file_hash: string | null
          file_name: string | null
          file_size: number | null
          finished_at: string | null
          id: string
          meta: Json | null
          mode: string
          organization_id: string
          resume_cursor: number
          rows_duplicated: number
          rows_failed: number
          rows_inserted: number
          rows_read: number
          rows_skipped: number
          rows_updated: number
          source: string
          started_at: string | null
          status: string
          strict: boolean
          table_name: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          cancelled_at?: string | null
          chunk_size?: number
          created_at?: string
          delete_missing?: boolean
          duration_ms?: number | null
          error_summary?: string | null
          file_hash?: string | null
          file_name?: string | null
          file_size?: number | null
          finished_at?: string | null
          id?: string
          meta?: Json | null
          mode?: string
          organization_id?: string
          resume_cursor?: number
          rows_duplicated?: number
          rows_failed?: number
          rows_inserted?: number
          rows_read?: number
          rows_skipped?: number
          rows_updated?: number
          source?: string
          started_at?: string | null
          status?: string
          strict?: boolean
          table_name: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          cancelled_at?: string | null
          chunk_size?: number
          created_at?: string
          delete_missing?: boolean
          duration_ms?: number | null
          error_summary?: string | null
          file_hash?: string | null
          file_name?: string | null
          file_size?: number | null
          finished_at?: string | null
          id?: string
          meta?: Json | null
          mode?: string
          organization_id?: string
          resume_cursor?: number
          rows_duplicated?: number
          rows_failed?: number
          rows_inserted?: number
          rows_read?: number
          rows_skipped?: number
          rows_updated?: number
          source?: string
          started_at?: string | null
          status?: string
          strict?: boolean
          table_name?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      import_locks: {
        Row: {
          job_id: string
          locked_at: string
          locked_by: string | null
          organization_id: string
          table_name: string
        }
        Insert: {
          job_id: string
          locked_at?: string
          locked_by?: string | null
          organization_id?: string
          table_name: string
        }
        Update: {
          job_id?: string
          locked_at?: string
          locked_by?: string | null
          organization_id?: string
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_locks_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "import_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      import_snapshots: {
        Row: {
          created_at: string
          id: string
          job_id: string
          organization_id: string
          payload: Json
          rows_backed_up: number
          table_name: string
        }
        Insert: {
          created_at?: string
          id?: string
          job_id: string
          organization_id?: string
          payload: Json
          rows_backed_up?: number
          table_name: string
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string
          organization_id?: string
          payload?: Json
          rows_backed_up?: number
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_snapshots_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "import_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      import_upload_chunks: {
        Row: {
          byte_size: number
          chunk_index: number
          created_at: string
          data: string
          session_id: string
          sha256: string
        }
        Insert: {
          byte_size: number
          chunk_index: number
          created_at?: string
          data: string
          session_id: string
          sha256: string
        }
        Update: {
          byte_size?: number
          chunk_index?: number
          created_at?: string
          data?: string
          session_id?: string
          sha256?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_upload_chunks_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "import_upload_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      import_upload_sessions: {
        Row: {
          chunk_size: number
          completed_at: string | null
          created_at: string
          file_hash: string
          file_name: string
          file_size: number
          id: string
          organization_id: string
          status: string
          total_chunks: number
          updated_at: string
          user_id: string | null
          verified_hash: string | null
        }
        Insert: {
          chunk_size: number
          completed_at?: string | null
          created_at?: string
          file_hash: string
          file_name: string
          file_size: number
          id?: string
          organization_id?: string
          status?: string
          total_chunks: number
          updated_at?: string
          user_id?: string | null
          verified_hash?: string | null
        }
        Update: {
          chunk_size?: number
          completed_at?: string | null
          created_at?: string
          file_hash?: string
          file_name?: string
          file_size?: number
          id?: string
          organization_id?: string
          status?: string
          total_chunks?: number
          updated_at?: string
          user_id?: string | null
          verified_hash?: string | null
        }
        Relationships: []
      }
      login_history: {
        Row: {
          created_at: string
          device: string | null
          id: string
          ip_address: string | null
          organization_id: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          device?: string | null
          id?: string
          ip_address?: string | null
          organization_id?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          device?: string | null
          id?: string
          ip_address?: string | null
          organization_id?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          audience: string
          body: string | null
          created_at: string
          created_by: string | null
          id: string
          order_id: string | null
          organization_id: string
          read_at: string | null
          tier: Database["public"]["Enums"]["customer_tier"] | null
          title: string
          user_id: string | null
        }
        Insert: {
          audience?: string
          body?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          order_id?: string | null
          organization_id?: string
          read_at?: string | null
          tier?: Database["public"]["Enums"]["customer_tier"] | null
          title: string
          user_id?: string | null
        }
        Update: {
          audience?: string
          body?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          order_id?: string | null
          organization_id?: string
          read_at?: string | null
          tier?: Database["public"]["Enums"]["customer_tier"] | null
          title?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_items: {
        Row: {
          created_at: string
          expires_at: string | null
          id: string
          label: string
          organization_id: string
          price: number | null
          product_id: string | null
          sort_order: number
        }
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: string
          label: string
          organization_id?: string
          price?: number | null
          product_id?: string | null
          sort_order?: number
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: string
          label?: string
          organization_id?: string
          price?: number | null
          product_id?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "offer_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      onyx_config: {
        Row: {
          api_key_hash: string | null
          created_at: string
          enabled: boolean
          id: string
          last_rotated_at: string | null
          notes: string | null
          updated_at: string
        }
        Insert: {
          api_key_hash?: string | null
          created_at?: string
          enabled?: boolean
          id?: string
          last_rotated_at?: string | null
          notes?: string | null
          updated_at?: string
        }
        Update: {
          api_key_hash?: string | null
          created_at?: string
          enabled?: boolean
          id?: string
          last_rotated_at?: string | null
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      onyx_dataset_rows: {
        Row: {
          amount: number | null
          category: string | null
          cost: number | null
          created_at: string
          customer: string | null
          dataset_id: string
          doc_date: string | null
          id: number
          kind: string
          name: string | null
          organization_id: string
          price: number | null
          quantity: number | null
          raw: Json
          sku: string | null
          supplier: string | null
          warehouse: string | null
        }
        Insert: {
          amount?: number | null
          category?: string | null
          cost?: number | null
          created_at?: string
          customer?: string | null
          dataset_id: string
          doc_date?: string | null
          id?: number
          kind: string
          name?: string | null
          organization_id?: string
          price?: number | null
          quantity?: number | null
          raw?: Json
          sku?: string | null
          supplier?: string | null
          warehouse?: string | null
        }
        Update: {
          amount?: number | null
          category?: string | null
          cost?: number | null
          created_at?: string
          customer?: string | null
          dataset_id?: string
          doc_date?: string | null
          id?: number
          kind?: string
          name?: string | null
          organization_id?: string
          price?: number | null
          quantity?: number | null
          raw?: Json
          sku?: string | null
          supplier?: string | null
          warehouse?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "onyx_dataset_rows_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "onyx_datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      onyx_datasets: {
        Row: {
          analyzed_at: string | null
          created_at: string
          created_by: string | null
          file_name: string | null
          id: string
          kind: string
          name: string
          notes: string | null
          organization_id: string
          row_count: number
          source_label: string
          updated_at: string
        }
        Insert: {
          analyzed_at?: string | null
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          id?: string
          kind?: string
          name: string
          notes?: string | null
          organization_id?: string
          row_count?: number
          source_label?: string
          updated_at?: string
        }
        Update: {
          analyzed_at?: string | null
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          id?: string
          kind?: string
          name?: string
          notes?: string | null
          organization_id?: string
          row_count?: number
          source_label?: string
          updated_at?: string
        }
        Relationships: []
      }
      onyx_idempotency: {
        Row: {
          batch_id: string | null
          created_at: string
          dataset: string
          payload_key: string
          request_id: string | null
          rows_written: number
        }
        Insert: {
          batch_id?: string | null
          created_at?: string
          dataset: string
          payload_key: string
          request_id?: string | null
          rows_written?: number
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          dataset?: string
          payload_key?: string
          request_id?: string | null
          rows_written?: number
        }
        Relationships: []
      }
      onyx_rate_limit: {
        Row: {
          id: number
          occurred_at: string
          subject: string
        }
        Insert: {
          id?: number
          occurred_at?: string
          subject: string
        }
        Update: {
          id?: number
          occurred_at?: string
          subject?: string
        }
        Relationships: []
      }
      onyx_reconcile_runs: {
        Row: {
          created_at: string
          created_by: string | null
          dataset_id: string | null
          id: string
          mode: string
          organization_id: string
          snapshot_id: string | null
          source_label: string
          summary: Json
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          dataset_id?: string | null
          id?: string
          mode?: string
          organization_id?: string
          snapshot_id?: string | null
          source_label?: string
          summary?: Json
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dataset_id?: string | null
          id?: string
          mode?: string
          organization_id?: string
          snapshot_id?: string | null
          source_label?: string
          summary?: Json
        }
        Relationships: [
          {
            foreignKeyName: "onyx_reconcile_runs_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "onyx_datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      onyx_sync_log: {
        Row: {
          created_at: string
          dataset: string
          error_message: string | null
          id: string
          meta: Json | null
          request_id: string | null
          rows_received: number | null
          rows_written: number | null
          source_ip: string | null
          status: string
        }
        Insert: {
          created_at?: string
          dataset: string
          error_message?: string | null
          id?: string
          meta?: Json | null
          request_id?: string | null
          rows_received?: number | null
          rows_written?: number | null
          source_ip?: string | null
          status: string
        }
        Update: {
          created_at?: string
          dataset?: string
          error_message?: string | null
          id?: string
          meta?: Json | null
          request_id?: string | null
          rows_received?: number | null
          rows_written?: number | null
          source_ip?: string | null
          status?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          approved_quantity: number | null
          discount_snapshot: number
          id: string
          item_code: string | null
          line_total: number | null
          order_id: string
          organization_id: string
          product_id: string
          product_name: string
          product_name_snapshot: string | null
          quantity: number
          subtotal: number
          tax_snapshot: number
          unit_price: number
          unit_snapshot: string | null
        }
        Insert: {
          approved_quantity?: number | null
          discount_snapshot?: number
          id?: string
          item_code?: string | null
          line_total?: number | null
          order_id: string
          organization_id?: string
          product_id: string
          product_name: string
          product_name_snapshot?: string | null
          quantity: number
          subtotal: number
          tax_snapshot?: number
          unit_price: number
          unit_snapshot?: string | null
        }
        Update: {
          approved_quantity?: number | null
          discount_snapshot?: number
          id?: string
          item_code?: string | null
          line_total?: number | null
          order_id?: string
          organization_id?: string
          product_id?: string
          product_name?: string
          product_name_snapshot?: string | null
          quantity?: number
          subtotal?: number
          tax_snapshot?: number
          unit_price?: number
          unit_snapshot?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          note: string | null
          order_id: string
          organization_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id: string
          organization_id?: string
          status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_id?: string
          organization_id?: string
          status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          admin_read_at: string | null
          admin_read_by: string | null
          cancel_reason: string | null
          created_at: string
          deleted_at: string | null
          feedback: string | null
          id: string
          invoice_snapshot: Json | null
          items_modified: boolean
          last_admin_edit_at: string | null
          notes: string | null
          order_code: string | null
          order_number: number
          organization_id: string
          price_snapshot: Json | null
          rated_at: string | null
          rating: number | null
          received_at: string
          statement: string | null
          status: Database["public"]["Enums"]["order_status"]
          stock_deducted: boolean
          tier: Database["public"]["Enums"]["customer_tier"]
          total: number
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_read_at?: string | null
          admin_read_by?: string | null
          cancel_reason?: string | null
          created_at?: string
          deleted_at?: string | null
          feedback?: string | null
          id?: string
          invoice_snapshot?: Json | null
          items_modified?: boolean
          last_admin_edit_at?: string | null
          notes?: string | null
          order_code?: string | null
          order_number?: number
          organization_id?: string
          price_snapshot?: Json | null
          rated_at?: string | null
          rating?: number | null
          received_at?: string
          statement?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          stock_deducted?: boolean
          tier: Database["public"]["Enums"]["customer_tier"]
          total?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_read_at?: string | null
          admin_read_by?: string | null
          cancel_reason?: string | null
          created_at?: string
          deleted_at?: string | null
          feedback?: string | null
          id?: string
          invoice_snapshot?: Json | null
          items_modified?: boolean
          last_admin_edit_at?: string | null
          notes?: string | null
          order_code?: string | null
          order_number?: number
          organization_id?: string
          price_snapshot?: Json | null
          rated_at?: string | null
          rating?: number | null
          received_at?: string
          statement?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          stock_deducted?: boolean
          tier?: Database["public"]["Enums"]["customer_tier"]
          total?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      outbox_consumptions: {
        Row: {
          consumed_at: string
          consumer: string
          event_id: string
          organization_id: string
          result: Json | null
        }
        Insert: {
          consumed_at?: string
          consumer: string
          event_id: string
          organization_id?: string
          result?: Json | null
        }
        Update: {
          consumed_at?: string
          consumer?: string
          event_id?: string
          organization_id?: string
          result?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "outbox_consumptions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "outbox_events"
            referencedColumns: ["id"]
          },
        ]
      }
      outbox_events: {
        Row: {
          attempts: number
          available_at: string
          created_at: string
          dead_reason: string | null
          event_key: string
          id: string
          last_error: string | null
          locked_by: string | null
          locked_until: string | null
          max_attempts: number
          organization_id: string
          payload: Json
          processed_at: string | null
          queue: string
          status: string
          topic: string
          updated_at: string
        }
        Insert: {
          attempts?: number
          available_at?: string
          created_at?: string
          dead_reason?: string | null
          event_key: string
          id?: string
          last_error?: string | null
          locked_by?: string | null
          locked_until?: string | null
          max_attempts?: number
          organization_id?: string
          payload?: Json
          processed_at?: string | null
          queue: string
          status?: string
          topic: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          available_at?: string
          created_at?: string
          dead_reason?: string | null
          event_key?: string
          id?: string
          last_error?: string | null
          locked_by?: string | null
          locked_until?: string | null
          max_attempts?: number
          organization_id?: string
          payload?: Json
          processed_at?: string | null
          queue?: string
          status?: string
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      owner_bootstrap_state: {
        Row: {
          attempts: number
          completed: boolean
          completed_at: string | null
          completed_user_id: string | null
          created_at: string
          id: number
          updated_at: string
        }
        Insert: {
          attempts?: number
          completed?: boolean
          completed_at?: string | null
          completed_user_id?: string | null
          created_at?: string
          id?: number
          updated_at?: string
        }
        Update: {
          attempts?: number
          completed?: boolean
          completed_at?: string | null
          completed_user_id?: string | null
          created_at?: string
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      ownership_changes: {
        Row: {
          change_type: string
          changed_at: string
          created_by: string | null
          from_owner: string | null
          id: string
          note: string | null
          to_owner: string | null
        }
        Insert: {
          change_type: string
          changed_at?: string
          created_by?: string | null
          from_owner?: string | null
          id?: string
          note?: string | null
          to_owner?: string | null
        }
        Update: {
          change_type?: string
          changed_at?: string
          created_by?: string | null
          from_owner?: string | null
          id?: string
          note?: string | null
          to_owner?: string | null
        }
        Relationships: []
      }
      password_fingerprints: {
        Row: {
          created_at: string
          fingerprint: string
          subject: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          fingerprint: string
          subject: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          fingerprint?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      password_reset_requests: {
        Row: {
          created_at: string
          handled_at: string | null
          handled_by: string | null
          id: string
          phone: string
          status: string
        }
        Insert: {
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          phone: string
          status?: string
        }
        Update: {
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          phone?: string
          status?: string
        }
        Relationships: []
      }
      permission_registry: {
        Row: {
          created_at: string
          label: string
          permission: string
        }
        Insert: {
          created_at?: string
          label: string
          permission: string
        }
        Update: {
          created_at?: string
          label?: string
          permission?: string
        }
        Relationships: []
      }
      platform_templates: {
        Row: {
          changelog: string | null
          columns: Json
          created_at: string
          created_by: string | null
          description: string | null
          erp_source: string
          id: string
          kind: string
          name: string
          options: Json
          status: string
          target_table: string
          template_key: string
          updated_at: string
          version: number
        }
        Insert: {
          changelog?: string | null
          columns?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          erp_source?: string
          id?: string
          kind?: string
          name: string
          options?: Json
          status?: string
          target_table: string
          template_key: string
          updated_at?: string
          version?: number
        }
        Update: {
          changelog?: string | null
          columns?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          erp_source?: string
          id?: string
          kind?: string
          name?: string
          options?: Json
          status?: string
          target_table?: string
          template_key?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      price_change_log: {
        Row: {
          batch_id: string | null
          changed_by: string | null
          created_at: string
          id: string
          new_price: number
          old_price: number | null
          organization_id: string
          product_id: string
          reason: string | null
          rule_id: string | null
          source: string
          tier: Database["public"]["Enums"]["customer_tier"]
        }
        Insert: {
          batch_id?: string | null
          changed_by?: string | null
          created_at?: string
          id?: string
          new_price: number
          old_price?: number | null
          organization_id?: string
          product_id: string
          reason?: string | null
          rule_id?: string | null
          source?: string
          tier: Database["public"]["Enums"]["customer_tier"]
        }
        Update: {
          batch_id?: string | null
          changed_by?: string | null
          created_at?: string
          id?: string
          new_price?: number
          old_price?: number | null
          organization_id?: string
          product_id?: string
          reason?: string | null
          rule_id?: string | null
          source?: string
          tier?: Database["public"]["Enums"]["customer_tier"]
        }
        Relationships: [
          {
            foreignKeyName: "price_change_log_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_change_log_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "pricing_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_rules: {
        Row: {
          basis: string
          category_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          mode: string
          notes: string | null
          organization_id: string
          product_id: string | null
          rounding: number
          scope: string
          tier: Database["public"]["Enums"]["customer_tier"]
          unit: string | null
          updated_at: string
          value: number
        }
        Insert: {
          basis?: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          mode?: string
          notes?: string | null
          organization_id?: string
          product_id?: string | null
          rounding?: number
          scope: string
          tier: Database["public"]["Enums"]["customer_tier"]
          unit?: string | null
          updated_at?: string
          value?: number
        }
        Update: {
          basis?: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          mode?: string
          notes?: string | null
          organization_id?: string
          product_id?: string | null
          rounding?: number
          scope?: string
          tier?: Database["public"]["Enums"]["customer_tier"]
          unit?: string | null
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "pricing_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pricing_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_prices: {
        Row: {
          id: string
          is_locked: boolean
          locked_at: string | null
          locked_by: string | null
          organization_id: string
          price: number
          product_id: string
          tier: Database["public"]["Enums"]["customer_tier"]
        }
        Insert: {
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          organization_id?: string
          price?: number
          product_id: string
          tier: Database["public"]["Enums"]["customer_tier"]
        }
        Update: {
          id?: string
          is_locked?: boolean
          locked_at?: string | null
          locked_by?: string | null
          organization_id?: string
          price?: number
          product_id?: string
          tier?: Database["public"]["Enums"]["customer_tier"]
        }
        Relationships: [
          {
            foreignKeyName: "product_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          barcode: string | null
          category_id: string | null
          created_at: string
          deleted_at: string | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_customer_visible: boolean
          is_featured: boolean
          low_stock_threshold: number
          name: string
          normalization_version: number
          organization_id: string
          search_index_version: number
          search_norm: string | null
          sku: string | null
          stock: number
          stock_baseline: number
          unit: string | null
          updated_at: string
        }
        Insert: {
          barcode?: string | null
          category_id?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_customer_visible?: boolean
          is_featured?: boolean
          low_stock_threshold?: number
          name: string
          normalization_version?: number
          organization_id?: string
          search_index_version?: number
          search_norm?: string | null
          sku?: string | null
          stock?: number
          stock_baseline?: number
          unit?: string | null
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          category_id?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_customer_visible?: boolean
          is_featured?: boolean
          low_stock_threshold?: number
          name?: string
          normalization_version?: number
          organization_id?: string
          search_index_version?: number
          search_norm?: string | null
          sku?: string | null
          stock?: number
          stock_baseline?: number
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_no: string | null
          archived_at: string | null
          city: string | null
          created_at: string
          customer_code: string | null
          customer_group: string | null
          full_name: string
          id: string
          is_active: boolean
          is_approved: boolean
          last_deal_date: string | null
          organization_id: string
          phone: string
          shop_name: string | null
          suspended: boolean
          tier: Database["public"]["Enums"]["customer_tier"]
          updated_at: string
        }
        Insert: {
          account_no?: string | null
          archived_at?: string | null
          city?: string | null
          created_at?: string
          customer_code?: string | null
          customer_group?: string | null
          full_name: string
          id: string
          is_active?: boolean
          is_approved?: boolean
          last_deal_date?: string | null
          organization_id?: string
          phone: string
          shop_name?: string | null
          suspended?: boolean
          tier?: Database["public"]["Enums"]["customer_tier"]
          updated_at?: string
        }
        Update: {
          account_no?: string | null
          archived_at?: string | null
          city?: string | null
          created_at?: string
          customer_code?: string | null
          customer_group?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          is_approved?: boolean
          last_deal_date?: string | null
          organization_id?: string
          phone?: string
          shop_name?: string | null
          suspended?: boolean
          tier?: Database["public"]["Enums"]["customer_tier"]
          updated_at?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          created_at: string
          permission: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Insert: {
          created_at?: string
          permission: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          created_at?: string
          permission?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_fkey"
            columns: ["permission"]
            isOneToOne: false
            referencedRelation: "permission_registry"
            referencedColumns: ["permission"]
          },
        ]
      }
      search_index_meta: {
        Row: {
          id: number
          last_reindex_at: string | null
          normalization_version: number
          search_index_version: number
        }
        Insert: {
          id?: number
          last_reindex_at?: string | null
          normalization_version?: number
          search_index_version?: number
        }
        Update: {
          id?: number
          last_reindex_at?: string | null
          normalization_version?: number
          search_index_version?: number
        }
        Relationships: []
      }
      security_hardening_backups: {
        Row: {
          created_at: string
          definition: string
          id: string
          kind: string
          object_name: string
          phase: string
        }
        Insert: {
          created_at?: string
          definition: string
          id?: string
          kind: string
          object_name: string
          phase: string
        }
        Update: {
          created_at?: string
          definition?: string
          id?: string
          kind?: string
          object_name?: string
          phase?: string
        }
        Relationships: []
      }
      security_rate_events: {
        Row: {
          channel: string
          id: string
          occurred_at: string
          reason: string
          subject: string | null
        }
        Insert: {
          channel: string
          id?: string
          occurred_at?: string
          reason: string
          subject?: string | null
        }
        Update: {
          channel?: string
          id?: string
          occurred_at?: string
          reason?: string
          subject?: string | null
        }
        Relationships: []
      }
      stock_sync_snapshots: {
        Row: {
          changes: Json
          created_at: string
          created_by: string | null
          id: string
          organization_id: string
          rolled_back_at: string | null
          rolled_back_by: string | null
          summary: Json
        }
        Insert: {
          changes?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          organization_id?: string
          rolled_back_at?: string | null
          rolled_back_by?: string | null
          summary?: Json
        }
        Update: {
          changes?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          organization_id?: string
          rolled_back_at?: string | null
          rolled_back_by?: string | null
          summary?: Json
        }
        Relationships: []
      }
      system_owner: {
        Row: {
          created_at: string
          id: number
          locked: boolean
          owner_email: string
          owner_user_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: number
          locked?: boolean
          owner_email: string
          owner_user_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: number
          locked?: boolean
          owner_email?: string
          owner_user_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      system_restore_points: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          label: string
          note: string | null
          organization_id: string
          payload: Json
          restored_at: string | null
          restored_by: string | null
          rows_count: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          label: string
          note?: string | null
          organization_id?: string
          payload?: Json
          restored_at?: string | null
          restored_by?: string | null
          rows_count?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          label?: string
          note?: string | null
          organization_id?: string
          payload?: Json
          restored_at?: string | null
          restored_by?: string | null
          rows_count?: number
        }
        Relationships: []
      }
      user_devices: {
        Row: {
          created_at: string
          device_id: string
          device_label: string | null
          id: string
          last_seen_at: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          device_id: string
          device_label?: string | null
          id?: string
          last_seen_at?: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          device_id?: string
          device_label?: string | null
          id?: string
          last_seen_at?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      ai_stock_latest_by_sku: {
        Row: {
          last_snapshot: string | null
          sku: string | null
          total_qty: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      ai_cashiers_summary: {
        Args: never
        Returns: {
          balance: number
          cashier_code: string
          cashier_name: string
          cashier_type: string
          last_movement: string
          pending: number
          received: number
          sent: number
          variance: number
        }[]
      }
      ai_customer_receivables_aging: {
        Args: never
        Returns: {
          bucket: string
          days_range: string
          invoice_count: number
          total_amount: number
        }[]
      }
      ai_inventory_turnover: {
        Args: { _months?: number }
        Returns: {
          avg_daily_sales: number
          current_qty: number
          frozen_capital: number
          name: string
          sku: string
          turnover_days: number
          unit_cost: number
          velocity_class: string
        }[]
      }
      ai_liquidity_kpis: {
        Args: never
        Returns: {
          cash_on_hand: number
          frozen_capital: number
          net_position_30d: number
          obligations_30d: number
          obligations_7d: number
          overdue_obligations: number
          overdue_receivables: number
          pending_incoming: number
          receivables_30d: number
          receivables_total: number
          stagnant_capital: number
          variance_total: number
        }[]
      }
      ai_low_stock: {
        Args: { _days_cover?: number }
        Returns: {
          avg_daily: number
          current_qty: number
          days_left: number
          sku: string
        }[]
      }
      ai_quota_status: {
        Args: { _org?: string }
        Returns: {
          blocked: boolean
          daily_cost: number
          daily_limit: number
          daily_pct: number
          monthly_cost: number
          monthly_limit: number
          monthly_pct: number
          organization_id: string
          per_request_token_limit: number
          requests_today: number
        }[]
      }
      ai_record_usage: {
        Args: {
          _cost: number
          _feature?: string
          _input_tokens: number
          _model: string
          _ms: number
          _org?: string
          _output_tokens: number
          _request_id: string
          _routing_tier?: string
          _status?: string
        }
        Returns: string
      }
      ai_refresh_snapshots_if_dirty: {
        Args: { _force?: boolean; _source?: string }
        Returns: {
          ran: boolean
          rows_total: number
        }[]
      }
      ai_sales_summary: {
        Args: { _months?: number }
        Returns: {
          avg_daily: number
          days_active: number
          sku: string
          total_qty: number
          total_revenue: number
        }[]
      }
      ai_upcoming_obligations: {
        Args: never
        Returns: {
          bucket: string
          days_range: string
          invoice_count: number
          total_amount: number
        }[]
      }
      apply_ai_stock_sync: {
        Args: never
        Returns: {
          ambiguous: number
          changes: Json
          matched: number
          snapshot_id: string
          unchanged: number
          unmatched: number
          updated: number
        }[]
      }
      ar_normalize: { Args: { _t: string }; Returns: string }
      archive_user: {
        Args: { _reason?: string; _user_id: string }
        Returns: undefined
      }
      auto_backup_tick: { Args: never; Returns: Json }
      can_edit_prices: { Args: { _user_id: string }; Returns: boolean }
      can_edit_stock: { Args: { _user_id: string }; Returns: boolean }
      can_import: { Args: { _table: string; _uid: string }; Returns: boolean }
      can_manage_catalog: { Args: { _uid: string }; Returns: boolean }
      can_manage_customers: { Args: { _uid: string }; Returns: boolean }
      can_manage_orders: { Args: { _uid: string }; Returns: boolean }
      can_run_import: { Args: { _uid: string }; Returns: boolean }
      claim_active_session: {
        Args: { _device_label?: string; _session_key: string }
        Returns: string
      }
      claim_owner_bootstrap: { Args: never; Returns: string }
      create_order: {
        Args: { _items: Json; _notes?: string }
        Returns: {
          order_code: string
          order_id: string
        }[]
      }
      create_restore_point: {
        Args: { _kind?: string; _label: string; _note?: string }
        Returns: string
      }
      current_org_id: { Args: never; Returns: string }
      current_user_tier: {
        Args: never
        Returns: Database["public"]["Enums"]["customer_tier"]
      }
      decide_device_request: {
        Args: { _approve: boolean; _reason?: string; _request_id: string }
        Returns: string
      }
      delete_restore_point: { Args: { _id: string }; Returns: undefined }
      finish_owner_bootstrap: {
        Args: { _ok: boolean; _user_id: string }
        Returns: undefined
      }
      has_permission: {
        Args: { _perm: string; _uid: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      heal_missing_profiles: {
        Args: never
        Returns: {
          healed_count: number
        }[]
      }
      idempotency_begin: {
        Args: {
          _hash: string
          _key: string
          _operation: string
          _ttl_minutes?: number
        }
        Returns: Json
      }
      idempotency_complete: {
        Args: { _key: string; _operation: string; _reference: string }
        Returns: boolean
      }
      idempotency_fail: {
        Args: { _key: string; _operation: string }
        Returns: boolean
      }
      import_acquire_lock: {
        Args: { _job: string; _table: string }
        Returns: boolean
      }
      import_capture_snapshot: {
        Args: { _job: string; _key_cols: string[]; _keys: Json; _table: string }
        Returns: number
      }
      import_job_finalize: {
        Args: { _job: string; _stats: Json; _status: string }
        Returns: undefined
      }
      import_release_lock: {
        Args: { _job: string; _table: string }
        Returns: undefined
      }
      import_undo_job: { Args: { _job: string }; Returns: Json }
      import_upsert_chunk: {
        Args: { _on_conflict: string; _rows: Json; _table: string }
        Returns: Json
      }
      is_admin_any: { Args: { _uid: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      is_system_admin: { Args: { _user_id: string }; Returns: boolean }
      log_audit_event: {
        Args: {
          _action: string
          _entity: string
          _entity_id?: string
          _meta?: Json
        }
        Returns: string
      }
      log_client_error: {
        Args: {
          _level?: string
          _message: string
          _meta?: Json
          _source?: string
          _stack?: string
          _url?: string
          _user_agent?: string
        }
        Returns: boolean
      }
      my_permissions: { Args: never; Returns: string[] }
      onyx_rate_check: {
        Args: { _limit?: number; _subject: string }
        Returns: boolean
      }
      onyx_reconcile_apply: { Args: { _dataset_id: string }; Returns: Json }
      onyx_reconcile_preview: { Args: { _dataset_id: string }; Returns: Json }
      org_probe_cleanup: { Args: { _pid: string }; Returns: undefined }
      org_probe_report: {
        Args: { _pid: string }
        Returns: {
          check_name: string
          detail: string
          passed: boolean
        }[]
      }
      org_probe_seed: { Args: { _pid: string }; Returns: string }
      outbox_ack: {
        Args: { _consumer: string; _id: string; _result?: Json }
        Returns: boolean
      }
      outbox_claim: {
        Args: {
          _lease_seconds?: number
          _limit?: number
          _queue: string
          _worker?: string
        }
        Returns: {
          attempts: number
          available_at: string
          created_at: string
          dead_reason: string | null
          event_key: string
          id: string
          last_error: string | null
          locked_by: string | null
          locked_until: string | null
          max_attempts: number
          organization_id: string
          payload: Json
          processed_at: string | null
          queue: string
          status: string
          topic: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "outbox_events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      outbox_emit: {
        Args: {
          _event_key: string
          _max_attempts?: number
          _payload?: Json
          _queue: string
          _topic: string
        }
        Returns: string
      }
      outbox_fail: {
        Args: { _base_delay_seconds?: number; _error: string; _id: string }
        Returns: string
      }
      outbox_recover_stuck: {
        Args: never
        Returns: {
          dead: number
          recovered: number
        }[]
      }
      outbox_stats: {
        Args: never
        Returns: {
          count: number
          oldest: string
          queue: string
          status: string
        }[]
      }
      owner_bootstrap_status: { Args: never; Returns: boolean }
      preview_ai_stock_sync: {
        Args: never
        Returns: {
          ai_skus: number
          ambiguous: number
          matched: number
          sample_ambiguous: Json
          sample_changes: Json
          sample_unmatched: Json
          unchanged: number
          unmatched: number
          will_update: number
        }[]
      }
      purge_restore_points: { Args: never; Returns: number }
      rebuild_invoice_snapshot: { Args: { _order_id: string }; Returns: Json }
      refresh_ai_snapshots_from_ops: {
        Args: never
        Returns: {
          customers: number
          movements: number
          out_batch_id: string
          products: number
          receivables: number
          sales: number
          stock: number
        }[]
      }
      register_device: {
        Args: {
          _device_id: string
          _device_label?: string
          _user_agent?: string
        }
        Returns: string
      }
      reindex_search: {
        Args: { _batch?: number }
        Returns: {
          reindexed: number
          remaining: number
        }[]
      }
      require_permission: {
        Args: { _context?: string; _perm: string }
        Returns: boolean
      }
      restore_system_point: {
        Args: { _id: string }
        Returns: {
          restored_rows: number
          safety_point: string
        }[]
      }
      restore_user: { Args: { _user_id: string }; Returns: undefined }
      rollback_ai_stock_sync: {
        Args: { _snapshot_id: string }
        Returns: {
          restored: number
        }[]
      }
      run_ai_rule_engine: {
        Args: { _org?: string }
        Returns: {
          cards_created: number
          rule: string
        }[]
      }
      search_products: {
        Args: { _q: string }
        Returns: {
          barcode: string | null
          category_id: string | null
          created_at: string
          deleted_at: string | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_customer_visible: boolean
          is_featured: boolean
          low_stock_threshold: number
          name: string
          normalization_version: number
          organization_id: string
          search_index_version: number
          search_norm: string | null
          sku: string | null
          stock: number
          stock_baseline: number
          unit: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "products"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      security_definer_audit: {
        Args: never
        Returns: {
          anon_executable: boolean
          function_name: string
          has_search_path: boolean
        }[]
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      system_health_check: {
        Args: never
        Returns: {
          check_name: string
          details: string
          status: string
        }[]
      }
      unbind_user_device: { Args: { _user_id: string }; Returns: undefined }
    }
    Enums: {
      app_role:
        | "admin"
        | "customer"
        | "moderator"
        | "system_admin"
        | "manager"
        | "warehouse"
        | "accountant"
        | "customer_manager"
        | "sales"
        | "developer"
      customer_tier: "wholesale_wholesale" | "wholesale" | "retail"
      order_status:
        | "pending"
        | "reviewing"
        | "confirmed"
        | "preparing"
        | "out_for_delivery"
        | "delivered"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "admin",
        "customer",
        "moderator",
        "system_admin",
        "manager",
        "warehouse",
        "accountant",
        "customer_manager",
        "sales",
        "developer",
      ],
      customer_tier: ["wholesale_wholesale", "wholesale", "retail"],
      order_status: [
        "pending",
        "reviewing",
        "confirmed",
        "preparing",
        "out_for_delivery",
        "delivered",
        "cancelled",
      ],
    },
  },
} as const
