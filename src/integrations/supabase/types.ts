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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_processing_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          error_message: string | null
          file_count: number
          id: string
          org_id: string
          report_id: string
          result_json: Json | null
          room_count: number
          scope_rooms: string[] | null
          status: string
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          file_count?: number
          id?: string
          org_id: string
          report_id: string
          result_json?: Json | null
          room_count?: number
          scope_rooms?: string[] | null
          status?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          file_count?: number
          id?: string
          org_id?: string
          report_id?: string
          result_json?: Json | null
          room_count?: number
          scope_rooms?: string[] | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_processing_jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_processing_jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_processing_jobs_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      audits: {
        Row: {
          action: string
          created_at: string | null
          entity_id: string
          entity_type: string
          id: string
          metadata_json: Json | null
          org_id: string
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string | null
          entity_id: string
          entity_type: string
          id?: string
          metadata_json?: Json | null
          org_id: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
          metadata_json?: Json | null
          org_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audits_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audits_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clauses: {
        Row: {
          created_at: string | null
          id: string
          key: string
          org_id: string
          tags: string[] | null
          text_el: string | null
          text_en: string
          text_tr: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          key: string
          org_id: string
          tags?: string[] | null
          text_el?: string | null
          text_en: string
          text_tr?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          key?: string
          org_id?: string
          tags?: string[] | null
          text_el?: string | null
          text_en?: string
          text_tr?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clauses_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clauses_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      clerk_locations: {
        Row: {
          address: string | null
          created_at: string
          id: string
          latitude: number
          longitude: number
          name: string
          org_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          latitude: number
          longitude: number
          name: string
          org_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          latitude?: number
          longitude?: number
          name?: string
          org_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clerk_locations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clerk_locations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      clerk_settings: {
        Row: {
          created_at: string
          default_start_lat: number | null
          default_start_lng: number | null
          end_location_id: string | null
          id: string
          max_drive_minutes_per_day: number
          max_visits_per_day: number
          org_id: string
          preferred_transport_mode: string
          start_location_id: string | null
          updated_at: string
          user_id: string
          working_hours: Json
        }
        Insert: {
          created_at?: string
          default_start_lat?: number | null
          default_start_lng?: number | null
          end_location_id?: string | null
          id?: string
          max_drive_minutes_per_day?: number
          max_visits_per_day?: number
          org_id: string
          preferred_transport_mode?: string
          start_location_id?: string | null
          updated_at?: string
          user_id: string
          working_hours?: Json
        }
        Update: {
          created_at?: string
          default_start_lat?: number | null
          default_start_lng?: number | null
          end_location_id?: string | null
          id?: string
          max_drive_minutes_per_day?: number
          max_visits_per_day?: number
          org_id?: string
          preferred_transport_mode?: string
          start_location_id?: string | null
          updated_at?: string
          user_id?: string
          working_hours?: Json
        }
        Relationships: [
          {
            foreignKeyName: "clerk_settings_end_location_id_fkey"
            columns: ["end_location_id"]
            isOneToOne: false
            referencedRelation: "clerk_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clerk_settings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clerk_settings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clerk_settings_start_location_id_fkey"
            columns: ["start_location_id"]
            isOneToOne: false
            referencedRelation: "clerk_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clerk_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          created_at: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          org_id: string
          phone: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          org_id: string
          phone?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          org_id?: string
          phone?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      condition_summaries: {
        Row: {
          bathroom_condition: string | null
          ceilings_condition: string | null
          created_at: string | null
          doors_condition: string | null
          floors_condition: string | null
          general_notes: string | null
          id: string
          kitchen_condition: string | null
          maintenance_required: string | null
          overall_condition: string | null
          report_id: string
          updated_at: string | null
          walls_condition: string | null
          windows_condition: string | null
        }
        Insert: {
          bathroom_condition?: string | null
          ceilings_condition?: string | null
          created_at?: string | null
          doors_condition?: string | null
          floors_condition?: string | null
          general_notes?: string | null
          id?: string
          kitchen_condition?: string | null
          maintenance_required?: string | null
          overall_condition?: string | null
          report_id: string
          updated_at?: string | null
          walls_condition?: string | null
          windows_condition?: string | null
        }
        Update: {
          bathroom_condition?: string | null
          ceilings_condition?: string | null
          created_at?: string | null
          doors_condition?: string | null
          floors_condition?: string | null
          general_notes?: string | null
          id?: string
          kitchen_condition?: string | null
          maintenance_required?: string | null
          overall_condition?: string | null
          report_id?: string
          updated_at?: string | null
          walls_condition?: string | null
          windows_condition?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "condition_summaries_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: true
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          last_message_at: string
          org_id: string
          user_a: string
          user_b: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string
          org_id: string
          user_a: string
          user_b: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string
          org_id?: string
          user_a?: string
          user_b?: string
        }
        Relationships: []
      }
      geocode_cache: {
        Row: {
          address_hash: string
          created_at: string
          expires_at: string
          latitude: number
          longitude: number
          normalized_address: string
          provider: string
        }
        Insert: {
          address_hash: string
          created_at?: string
          expires_at: string
          latitude: number
          longitude: number
          normalized_address: string
          provider?: string
        }
        Update: {
          address_hash?: string
          created_at?: string
          expires_at?: string
          latitude?: number
          longitude?: number
          normalized_address?: string
          provider?: string
        }
        Relationships: []
      }
      invitations: {
        Row: {
          created_at: string | null
          created_by: string
          email: string
          expires_at: string
          id: string
          org_id: string
          role: Database["public"]["Enums"]["app_role"]
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by: string
          email: string
          expires_at?: string
          id?: string
          org_id: string
          role: Database["public"]["Enums"]["app_role"]
          token?: string
          used_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          email?: string
          expires_at?: string
          id?: string
          org_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          token?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invitations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      issues: {
        Row: {
          cost_estimate: number | null
          created_at: string | null
          description: string | null
          due_date: string | null
          id: string
          item_id: string | null
          report_id: string
          severity: Database["public"]["Enums"]["issue_severity"] | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          cost_estimate?: number | null
          created_at?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          item_id?: string | null
          report_id: string
          severity?: Database["public"]["Enums"]["issue_severity"] | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          cost_estimate?: number | null
          created_at?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          item_id?: string | null
          report_id?: string
          severity?: Database["public"]["Enums"]["issue_severity"] | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "issues_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "report_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issues_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      keys: {
        Row: {
          created_at: string | null
          description: string
          id: string
          photo_id: string | null
          quantity: number | null
          report_id: string
        }
        Insert: {
          created_at?: string | null
          description: string
          id?: string
          photo_id?: string | null
          quantity?: number | null
          report_id: string
        }
        Update: {
          created_at?: string | null
          description?: string
          id?: string
          photo_id?: string | null
          quantity?: number | null
          report_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "keys_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "keys_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      media: {
        Row: {
          annotations_json: Json | null
          caption: string | null
          created_at: string | null
          id: string
          item_id: string | null
          report_id: string
          room_name: string | null
          type: string | null
          url: string
        }
        Insert: {
          annotations_json?: Json | null
          caption?: string | null
          created_at?: string | null
          id?: string
          item_id?: string | null
          report_id: string
          room_name?: string | null
          type?: string | null
          url: string
        }
        Update: {
          annotations_json?: Json | null
          caption?: string | null
          created_at?: string | null
          id?: string
          item_id?: string | null
          report_id?: string
          room_name?: string | null
          type?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "report_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      media_items: {
        Row: {
          auto_classified: boolean
          confidence: number | null
          created_at: string
          item_id: string
          media_id: string
        }
        Insert: {
          auto_classified?: boolean
          confidence?: number | null
          created_at?: string
          item_id: string
          media_id: string
        }
        Update: {
          auto_classified?: boolean
          confidence?: number | null
          created_at?: string
          item_id?: string
          media_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "report_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_items_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachment_duration_ms: number | null
          attachment_name: string | null
          attachment_path: string | null
          attachment_size: number | null
          attachment_type: string | null
          body: string | null
          conversation_id: string
          created_at: string
          id: string
          org_id: string
          read_at: string | null
          recipient_id: string
          sender_id: string
        }
        Insert: {
          attachment_duration_ms?: number | null
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          body?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          org_id: string
          read_at?: string | null
          recipient_id: string
          sender_id: string
        }
        Update: {
          attachment_duration_ms?: number | null
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          body?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          org_id?: string
          read_at?: string | null
          recipient_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      meter_readings: {
        Row: {
          checklist_id: string
          created_at: string | null
          id: string
          meter_type: string
          notes: string | null
          photo_url: string | null
          reading: number
          unit: string | null
        }
        Insert: {
          checklist_id: string
          created_at?: string | null
          id?: string
          meter_type: string
          notes?: string | null
          photo_url?: string | null
          reading: number
          unit?: string | null
        }
        Update: {
          checklist_id?: string
          created_at?: string | null
          id?: string
          meter_type?: string
          notes?: string | null
          photo_url?: string | null
          reading?: number
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meter_readings_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "report_checklists"
            referencedColumns: ["id"]
          },
        ]
      }
      meters: {
        Row: {
          created_at: string | null
          id: string
          photo_id: string | null
          reading: number
          report_id: string
          type: string
          unit: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          photo_id?: string | null
          reading: number
          report_id: string
          type: string
          unit?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          photo_id?: string | null
          reading?: number
          report_id?: string
          type?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meters_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meters_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          action_url: string | null
          created_at: string
          expires_at: string | null
          id: string
          message: string
          metadata: Json | null
          read: boolean | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          action_url?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          message: string
          metadata?: Json | null
          read?: boolean | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          action_url?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          message?: string
          metadata?: Json | null
          read?: boolean | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      organizations: {
        Row: {
          brand_colors: Json | null
          created_at: string | null
          id: string
          locale_default: string | null
          logo_url: string | null
          messaging_policy: Database["public"]["Enums"]["messaging_policy"]
          n8n_technical_webhook_secret: string | null
          n8n_technical_webhook_url: string | null
          n8n_webhook_secret: string | null
          n8n_webhook_url: string | null
          name: string
          updated_at: string | null
        }
        Insert: {
          brand_colors?: Json | null
          created_at?: string | null
          id?: string
          locale_default?: string | null
          logo_url?: string | null
          messaging_policy?: Database["public"]["Enums"]["messaging_policy"]
          n8n_technical_webhook_secret?: string | null
          n8n_technical_webhook_url?: string | null
          n8n_webhook_secret?: string | null
          n8n_webhook_url?: string | null
          name: string
          updated_at?: string | null
        }
        Update: {
          brand_colors?: Json | null
          created_at?: string | null
          id?: string
          locale_default?: string | null
          logo_url?: string | null
          messaging_policy?: Database["public"]["Enums"]["messaging_policy"]
          n8n_technical_webhook_secret?: string | null
          n8n_technical_webhook_url?: string | null
          n8n_webhook_secret?: string | null
          n8n_webhook_url?: string | null
          name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          email: string
          id: string
          locale: string | null
          name: string
          org_id: string | null
          surname: string | null
          updated_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          email: string
          id: string
          locale?: string | null
          name: string
          org_id?: string | null
          surname?: string | null
          updated_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          email?: string
          id?: string
          locale?: string | null
          name?: string
          org_id?: string | null
          surname?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      properties: {
        Row: {
          address_line1: string
          address_line2: string | null
          bathrooms: number | null
          bedrooms: number | null
          city: string
          client_id: string | null
          country: string | null
          created_at: string | null
          created_by: string | null
          due_date: string | null
          estimated_service_minutes: number | null
          furnishing_status: string | null
          id: string
          latitude: number | null
          longitude: number | null
          notes: string | null
          org_id: string
          postcode: string | null
          priority: number | null
          property_type: string | null
          remote_id: string | null
          tags: string[] | null
          time_window_end: string | null
          time_window_start: string | null
          updated_at: string | null
          uprn: string | null
        }
        Insert: {
          address_line1: string
          address_line2?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          city: string
          client_id?: string | null
          country?: string | null
          created_at?: string | null
          created_by?: string | null
          due_date?: string | null
          estimated_service_minutes?: number | null
          furnishing_status?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
          org_id: string
          postcode?: string | null
          priority?: number | null
          property_type?: string | null
          remote_id?: string | null
          tags?: string[] | null
          time_window_end?: string | null
          time_window_start?: string | null
          updated_at?: string | null
          uprn?: string | null
        }
        Update: {
          address_line1?: string
          address_line2?: string | null
          bathrooms?: number | null
          bedrooms?: number | null
          city?: string
          client_id?: string | null
          country?: string | null
          created_at?: string | null
          created_by?: string | null
          due_date?: string | null
          estimated_service_minutes?: number | null
          furnishing_status?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
          org_id?: string
          postcode?: string | null
          priority?: number | null
          property_type?: string | null
          remote_id?: string | null
          tags?: string[] | null
          time_window_end?: string | null
          time_window_start?: string | null
          updated_at?: string | null
          uprn?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "properties_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      property_filter_segments: {
        Row: {
          created_at: string | null
          filters: Json
          id: string
          name: string
          org_id: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          filters?: Json
          id?: string
          name: string
          org_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          filters?: Json
          id?: string
          name?: string
          org_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_filter_segments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_filter_segments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      property_units: {
        Row: {
          bathrooms: number | null
          bedrooms: number | null
          created_at: string | null
          floor: number | null
          id: string
          notes: string | null
          property_id: string
          square_feet: number | null
          unit_name: string | null
          unit_number: string
          updated_at: string | null
        }
        Insert: {
          bathrooms?: number | null
          bedrooms?: number | null
          created_at?: string | null
          floor?: number | null
          id?: string
          notes?: string | null
          property_id: string
          square_feet?: number | null
          unit_name?: string | null
          unit_number: string
          updated_at?: string | null
        }
        Update: {
          bathrooms?: number | null
          bedrooms?: number | null
          created_at?: string | null
          floor?: number | null
          id?: string
          notes?: string | null
          property_id?: string
          square_feet?: number | null
          unit_name?: string | null
          unit_number?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_units_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      report_checklists: {
        Row: {
          carbon_monoxide_alarm: boolean | null
          cleaning_notes: string | null
          cleaning_required: boolean | null
          created_at: string | null
          custom_items: Json
          electricity_working: boolean | null
          fire_alarm_notes: string | null
          fire_alarm_working: boolean | null
          heating_working: boolean | null
          id: string
          keys_count: number | null
          keys_description: string | null
          keys_photo_url: string | null
          odor_description: string | null
          odor_present: boolean | null
          pet_notes: string | null
          pets_allowed: boolean | null
          pets_present: boolean | null
          report_id: string
          smoke_detectors_count: number | null
          smoking_allowed: boolean | null
          smoking_evidence: string | null
          updated_at: string | null
          water_working: boolean | null
        }
        Insert: {
          carbon_monoxide_alarm?: boolean | null
          cleaning_notes?: string | null
          cleaning_required?: boolean | null
          created_at?: string | null
          custom_items?: Json
          electricity_working?: boolean | null
          fire_alarm_notes?: string | null
          fire_alarm_working?: boolean | null
          heating_working?: boolean | null
          id?: string
          keys_count?: number | null
          keys_description?: string | null
          keys_photo_url?: string | null
          odor_description?: string | null
          odor_present?: boolean | null
          pet_notes?: string | null
          pets_allowed?: boolean | null
          pets_present?: boolean | null
          report_id: string
          smoke_detectors_count?: number | null
          smoking_allowed?: boolean | null
          smoking_evidence?: string | null
          updated_at?: string | null
          water_working?: boolean | null
        }
        Update: {
          carbon_monoxide_alarm?: boolean | null
          cleaning_notes?: string | null
          cleaning_required?: boolean | null
          created_at?: string | null
          custom_items?: Json
          electricity_working?: boolean | null
          fire_alarm_notes?: string | null
          fire_alarm_working?: boolean | null
          heating_working?: boolean | null
          id?: string
          keys_count?: number | null
          keys_description?: string | null
          keys_photo_url?: string | null
          odor_description?: string | null
          odor_present?: boolean | null
          pet_notes?: string | null
          pets_allowed?: boolean | null
          pets_present?: boolean | null
          report_id?: string
          smoke_detectors_count?: number | null
          smoking_allowed?: boolean | null
          smoking_evidence?: string | null
          updated_at?: string | null
          water_working?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "report_checklists_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      report_items: {
        Row: {
          amendment_baseline_json: Json | null
          change_statement: string | null
          change_status: string | null
          condition: Database["public"]["Enums"]["condition_rating"] | null
          created_at: string | null
          findings_json: Json | null
          id: string
          item_order: number
          name: string
          notes: string | null
          room_id: string | null
          section_id: string
          updated_at: string | null
        }
        Insert: {
          amendment_baseline_json?: Json | null
          change_statement?: string | null
          change_status?: string | null
          condition?: Database["public"]["Enums"]["condition_rating"] | null
          created_at?: string | null
          findings_json?: Json | null
          id?: string
          item_order?: number
          name: string
          notes?: string | null
          room_id?: string | null
          section_id: string
          updated_at?: string | null
        }
        Update: {
          amendment_baseline_json?: Json | null
          change_statement?: string | null
          change_status?: string | null
          condition?: Database["public"]["Enums"]["condition_rating"] | null
          created_at?: string | null
          findings_json?: Json | null
          id?: string
          item_order?: number
          name?: string
          notes?: string | null
          room_id?: string | null
          section_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "report_items_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_items_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "report_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      report_sections: {
        Row: {
          created_at: string | null
          id: string
          json_data: Json | null
          key: string
          report_id: string
          section_order: number | null
          title: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          json_data?: Json | null
          key: string
          report_id: string
          section_order?: number | null
          title: string
        }
        Update: {
          created_at?: string | null
          id?: string
          json_data?: Json | null
          key?: string
          report_id?: string
          section_order?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_sections_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      report_tenants: {
        Row: {
          created_at: string
          created_by: string | null
          email: string
          id: string
          invitation_id: string | null
          name: string | null
          report_id: string
          signature_id: string | null
          signed_at: string | null
          tenant_user_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          email: string
          id?: string
          invitation_id?: string | null
          name?: string | null
          report_id: string
          signature_id?: string | null
          signed_at?: string | null
          tenant_user_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string
          id?: string
          invitation_id?: string | null
          name?: string | null
          report_id?: string
          signature_id?: string | null
          signed_at?: string | null
          tenant_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_tenants_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          assigned_user_id: string | null
          baseline_report_id: string | null
          clerk_display_name: string | null
          cover_media_id: string | null
          created_at: string | null
          created_by: string | null
          deleted_at: string | null
          finalized_at: string | null
          id: string
          last_amended_at: string | null
          occupants_count: number | null
          org_id: string
          property_id: string
          reference: string | null
          report_number: number | null
          scheduled_at: string | null
          status: Database["public"]["Enums"]["report_status"] | null
          template_id: string | null
          tenancy_end_date: string | null
          tenancy_start_date: string | null
          type: Database["public"]["Enums"]["report_type"]
          updated_at: string | null
          version: number | null
          workflow_state: Database["public"]["Enums"]["workflow_state"] | null
        }
        Insert: {
          assigned_user_id?: string | null
          baseline_report_id?: string | null
          clerk_display_name?: string | null
          cover_media_id?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          finalized_at?: string | null
          id?: string
          last_amended_at?: string | null
          occupants_count?: number | null
          org_id: string
          property_id: string
          reference?: string | null
          report_number?: number | null
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["report_status"] | null
          template_id?: string | null
          tenancy_end_date?: string | null
          tenancy_start_date?: string | null
          type: Database["public"]["Enums"]["report_type"]
          updated_at?: string | null
          version?: number | null
          workflow_state?: Database["public"]["Enums"]["workflow_state"] | null
        }
        Update: {
          assigned_user_id?: string | null
          baseline_report_id?: string | null
          clerk_display_name?: string | null
          cover_media_id?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          finalized_at?: string | null
          id?: string
          last_amended_at?: string | null
          occupants_count?: number | null
          org_id?: string
          property_id?: string
          reference?: string | null
          report_number?: number | null
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["report_status"] | null
          template_id?: string | null
          tenancy_end_date?: string | null
          tenancy_start_date?: string | null
          type?: Database["public"]["Enums"]["report_type"]
          updated_at?: string | null
          version?: number | null
          workflow_state?: Database["public"]["Enums"]["workflow_state"] | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_cover_media_id_fkey"
            columns: ["cover_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          created_at: string | null
          id: string
          name: string
          property_id: string
          room_order: number | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          property_id: string
          room_order?: number | null
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          property_id?: string
          room_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rooms_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      route_days: {
        Row: {
          clerk_id: string
          created_at: string
          id: string
          org_id: string
          route_date: string
          status: string
          total_drive_minutes: number | null
          total_service_minutes: number | null
          total_stops: number
          updated_at: string
        }
        Insert: {
          clerk_id: string
          created_at?: string
          id?: string
          org_id: string
          route_date: string
          status?: string
          total_drive_minutes?: number | null
          total_service_minutes?: number | null
          total_stops?: number
          updated_at?: string
        }
        Update: {
          clerk_id?: string
          created_at?: string
          id?: string
          org_id?: string
          route_date?: string
          status?: string
          total_drive_minutes?: number | null
          total_service_minutes?: number | null
          total_stops?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "route_days_clerk_id_fkey"
            columns: ["clerk_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_days_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_days_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      route_matrix_cache: {
        Row: {
          cache_id: string
          created_at: string
          elements: Json
          expires_at: string
          org_id: string | null
          source: string
        }
        Insert: {
          cache_id: string
          created_at?: string
          elements: Json
          expires_at: string
          org_id?: string | null
          source?: string
        }
        Update: {
          cache_id?: string
          created_at?: string
          elements?: Json
          expires_at?: string
          org_id?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "route_matrix_cache_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "route_matrix_cache_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_events: {
        Row: {
          clerk_id: string
          created_at: string
          drive_minutes_from_previous: number | null
          end_time: string
          id: string
          org_id: string
          property_id: string
          report_id: string | null
          route_day_id: string
          route_polyline: string | null
          sequence_index: number
          service_minutes: number
          start_time: string
          status: string
          transport_mode: string | null
        }
        Insert: {
          clerk_id: string
          created_at?: string
          drive_minutes_from_previous?: number | null
          end_time: string
          id?: string
          org_id: string
          property_id: string
          report_id?: string | null
          route_day_id: string
          route_polyline?: string | null
          sequence_index?: number
          service_minutes?: number
          start_time: string
          status?: string
          transport_mode?: string | null
        }
        Update: {
          clerk_id?: string
          created_at?: string
          drive_minutes_from_previous?: number | null
          end_time?: string
          id?: string
          org_id?: string
          property_id?: string
          report_id?: string | null
          route_day_id?: string
          route_polyline?: string | null
          sequence_index?: number
          service_minutes?: number
          start_time?: string
          status?: string
          transport_mode?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "schedule_events_clerk_id_fkey"
            columns: ["clerk_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_events_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_events_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_events_route_day_id_fkey"
            columns: ["route_day_id"]
            isOneToOne: false
            referencedRelation: "route_days"
            referencedColumns: ["id"]
          },
        ]
      }
      shares: {
        Row: {
          access_count: number | null
          created_at: string | null
          email: string
          expires_at: string
          id: string
          report_id: string
          role_allowed: Database["public"]["Enums"]["app_role"]
          token: string
        }
        Insert: {
          access_count?: number | null
          created_at?: string | null
          email: string
          expires_at: string
          id?: string
          report_id: string
          role_allowed: Database["public"]["Enums"]["app_role"]
          token: string
        }
        Update: {
          access_count?: number | null
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          report_id?: string
          role_allowed?: Database["public"]["Enums"]["app_role"]
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "shares_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      signatures: {
        Row: {
          created_at: string | null
          hash: string | null
          id: string
          ip: string | null
          name: string
          report_id: string
          role: string
          signature_image_url: string | null
          signed_at: string | null
        }
        Insert: {
          created_at?: string | null
          hash?: string | null
          id?: string
          ip?: string | null
          name: string
          report_id: string
          role: string
          signature_image_url?: string | null
          signed_at?: string | null
        }
        Update: {
          created_at?: string | null
          hash?: string | null
          id?: string
          ip?: string | null
          name?: string
          report_id?: string
          role?: string
          signature_image_url?: string | null
          signed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signatures_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      templates: {
        Row: {
          created_at: string | null
          id: string
          is_default: boolean | null
          json_schema: Json | null
          name: string
          org_id: string
          type: Database["public"]["Enums"]["report_type"]
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_default?: boolean | null
          json_schema?: Json | null
          name: string
          org_id: string
          type: Database["public"]["Enums"]["report_type"]
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_default?: boolean | null
          json_schema?: Json | null
          name?: string
          org_id?: string
          type?: Database["public"]["Enums"]["report_type"]
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "org_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_documents: {
        Row: {
          created_at: string | null
          document_type: string | null
          file_name: string
          file_type: string | null
          file_url: string
          id: string
          notes: string | null
          org_id: string
          report_id: string | null
          tenant_property_id: string
          uploaded_by: string
        }
        Insert: {
          created_at?: string | null
          document_type?: string | null
          file_name: string
          file_type?: string | null
          file_url: string
          id?: string
          notes?: string | null
          org_id: string
          report_id?: string | null
          tenant_property_id: string
          uploaded_by: string
        }
        Update: {
          created_at?: string | null
          document_type?: string | null
          file_name?: string
          file_type?: string | null
          file_url?: string
          id?: string
          notes?: string | null
          org_id?: string
          report_id?: string | null
          tenant_property_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_documents_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_documents_tenant_property_id_fkey"
            columns: ["tenant_property_id"]
            isOneToOne: false
            referencedRelation: "tenant_properties"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_properties: {
        Row: {
          created_at: string | null
          id: string
          is_current: boolean | null
          org_id: string
          property_id: string
          tenancy_end: string | null
          tenancy_start: string | null
          tenant_user_id: string
          unit_id: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_current?: boolean | null
          org_id: string
          property_id: string
          tenancy_end?: string | null
          tenancy_start?: string | null
          tenant_user_id: string
          unit_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_current?: boolean | null
          org_id?: string
          property_id?: string
          tenancy_end?: string | null
          tenancy_start?: string | null
          tenant_user_id?: string
          unit_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_properties_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_properties_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "property_units"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      org_safe_view: {
        Row: {
          brand_colors: Json | null
          created_at: string | null
          id: string | null
          locale_default: string | null
          logo_url: string | null
          n8n_technical_webhook_secret: string | null
          n8n_technical_webhook_url: string | null
          n8n_webhook_secret: string | null
          n8n_webhook_url: string | null
          name: string | null
          updated_at: string | null
        }
        Insert: {
          brand_colors?: Json | null
          created_at?: string | null
          id?: string | null
          locale_default?: string | null
          logo_url?: string | null
          n8n_technical_webhook_secret?: string | null
          n8n_technical_webhook_url?: string | null
          n8n_webhook_secret?: string | null
          n8n_webhook_url?: string | null
          name?: string | null
          updated_at?: string | null
        }
        Update: {
          brand_colors?: Json | null
          created_at?: string | null
          id?: string | null
          locale_default?: string | null
          logo_url?: string | null
          n8n_technical_webhook_secret?: string | null
          n8n_technical_webhook_url?: string | null
          n8n_webhook_secret?: string | null
          n8n_webhook_url?: string | null
          name?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_org_invitation: {
        Args: {
          _invitation_id: string
          _org_id: string
          _role: Database["public"]["Enums"]["app_role"]
        }
        Returns: Json
      }
      can_message: {
        Args: { _recipient: string; _sender: string }
        Returns: boolean
      }
      can_tenant_view_inspector_profile: {
        Args: { _inspector_id: string; _tenant_id: string }
        Returns: boolean
      }
      clone_report_from_baseline: {
        Args: { _baseline_report_id: string; _new_report_id: string }
        Returns: Json
      }
      decline_org_invitation: {
        Args: { _invitation_id: string }
        Returns: Json
      }
      delete_user_account: { Args: never; Returns: Json }
      generate_report_number: { Args: never; Returns: number }
      get_checklist_org_id: { Args: { _checklist_id: string }; Returns: string }
      get_invitation_by_token: { Args: { _token: string }; Returns: Json }
      get_media_org_id: { Args: { _media_id: string }; Returns: string }
      get_property_org_id: { Args: { _property_id: string }; Returns: string }
      get_report_org_id: { Args: { _report_id: string }; Returns: string }
      get_section_org_id: { Args: { _section_id: string }; Returns: string }
      get_tenant_org_id: { Args: { _user_id: string }; Returns: string }
      get_user_org_id: { Args: { _user_id: string }; Returns: string }
      has_assigned_report: {
        Args: { _property_id: string; _user_id: string }
        Returns: boolean
      }
      has_elevated_role: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_tenant_access: {
        Args: { _property_id: string; _user_id: string }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_agent: { Args: { _user_id: string }; Returns: boolean }
      is_conversation_participant: {
        Args: { _conv_id: string; _user_id: string }
        Returns: boolean
      }
      is_customer: { Args: { _user_id: string }; Returns: boolean }
      is_developer: { Args: { _user_id: string }; Returns: boolean }
      is_field_user: { Args: { _user_id: string }; Returns: boolean }
      refinalize_report: { Args: { _report_id: string }; Returns: Json }
      seed_report_from_template: {
        Args: { _report_id: string; _template_id: string }
        Returns: undefined
      }
      start_report_amendment: { Args: { _report_id: string }; Returns: Json }
    }
    Enums: {
      app_role:
        | "owner"
        | "manager"
        | "inspector"
        | "client"
        | "tenant"
        | "clerk"
        | "agent"
        | "developer"
      condition_rating: "new" | "good" | "fair" | "poor"
      issue_severity: "low" | "medium" | "high" | "critical"
      messaging_policy:
        | "everyone"
        | "admins_only"
        | "to_admins_only"
        | "disabled"
      report_status: "draft" | "awaiting_signature" | "finalized" | "amending"
      report_type:
        | "check_in"
        | "check_out"
        | "interim"
        | "snagging"
        | "technical_machinery"
      workflow_state:
        | "requested"
        | "pending"
        | "assigned"
        | "in_progress"
        | "review"
        | "completed"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
        "owner",
        "manager",
        "inspector",
        "client",
        "tenant",
        "clerk",
        "agent",
        "developer",
      ],
      condition_rating: ["new", "good", "fair", "poor"],
      issue_severity: ["low", "medium", "high", "critical"],
      messaging_policy: [
        "everyone",
        "admins_only",
        "to_admins_only",
        "disabled",
      ],
      report_status: ["draft", "awaiting_signature", "finalized", "amending"],
      report_type: [
        "check_in",
        "check_out",
        "interim",
        "snagging",
        "technical_machinery",
      ],
      workflow_state: [
        "requested",
        "pending",
        "assigned",
        "in_progress",
        "review",
        "completed",
        "cancelled",
      ],
    },
  },
} as const
