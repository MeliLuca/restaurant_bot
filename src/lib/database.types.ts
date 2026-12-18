import type { CustomSpec } from "@/lib/custom-dish/spec";

// Hand-written to match db/schema.sql. Once a Supabase project is linked,
// regenerate with: npx supabase gen types typescript --linked > src/lib/database.types.ts

export type TableStatus = "available" | "occupied" | "dirty";
export type OrderStatus = "open" | "paid" | "cancelled";
export type OrderType = "dine_in" | "takeaway";
export type ReservationStatus = "booked" | "seated" | "cancelled" | "no_show";
export type WaitlistStatus = "waiting" | "seated" | "left";
export type PrinterType = "CASSA" | "CUCINA" | "BAR";
/** "full" = a whole-bill payment taken online (the till checks out instead) */
export type PaymentKind = "even" | "items" | "full";
export type PaymentMethod = "till" | "online";
export type OrderItemSource = "staff" | "qr";
export type PaperSize = "80mm" | "58mm";
export type PrintJobStatus = "queued" | "sent" | "failed" | "held" | "discarded";
export type PrintJobKind = "comanda" | "cambio_tavolo" | "conto" | "test" | "other";
export type PrintTemplateKind = "COMANDA" | "CONTO";
export type TableShape = "rect" | "circle" | "path";

/** Scenery drawn on a floor map (walls, stages, labels…), in map units.
 * Mirrors the jsonb contract documented in the floor_maps migration. */
export type FloorMapElementStyle = "wall" | "area" | "arrow" | "divider";
/** Walls and dividers keep tables apart (Gestione Sala Smart); `off` = a
 * divider taken away for now: drawn faded, tables either side can join. */
interface SceneryLook {
  style?: FloorMapElementStyle;
  off?: boolean;
}
export type FloorMapElement =
  | ({ kind: "rect"; x: number; y: number; w: number; h: number } & SceneryLook)
  | ({ kind: "circle"; cx: number; cy: number; r: number } & SceneryLook)
  | ({
      kind: "ellipse";
      cx: number;
      cy: number;
      rx: number;
      ry: number;
      rotate?: number;
      label?: string;
    } & SceneryLook)
  | ({ kind: "path"; d: string } & SceneryLook)
  | {
      kind: "text";
      x: number;
      y: number;
      text: string;
      size?: number;
      rotate?: number;
      anchor?: "start" | "middle" | "end";
      font?: "serif" | "hand";
    };

/** What an Assistente AI chat is working on (ai_conversations.context):
 * a follow-up builds on it instead of starting over. Server-written. */
export interface AiChatContext {
  /** the task of the last answer */
  lastIntent?: string;
  /** the table request so far (TableSuggestResponse.request) */
  tables?: {
    partySize: number;
    time: string | null;
    tagIds: string[];
    /** the same features by name, to tell the model what is in progress */
    tagNames?: string[];
    mapId: string | null;
  };
  /** the period of the last analysis, in days */
  days?: number;
}

export interface Database {
  public: {
    Tables: {
      tables: {
        Row: {
          id: string;
          name: string;
          capacity: number;
          status: TableStatus;
          created_at: string;
          map_id: string | null;
          shape: TableShape;
          x: number | null;
          y: number | null;
          w: number | null;
          h: number | null;
          rotation: number;
          path: string | null;
          /** When the table went occupied (null unless occupied) — set by trigger */
          occupied_at: string | null;
          /** Zone inside its room (Gestione Sala Smart): zones never join */
          zone_id: string | null;
          /** Static per-table QR token for guest ordering (random, not the name) */
          qr_token: string;
        };
        Insert: {
          id?: string;
          name: string;
          capacity: number;
          status?: TableStatus;
          created_at?: string;
          map_id?: string | null;
          shape?: TableShape;
          x?: number | null;
          y?: number | null;
          w?: number | null;
          h?: number | null;
          rotation?: number;
          path?: string | null;
          occupied_at?: string | null;
          zone_id?: string | null;
          qr_token?: string;
        };
        Update: {
          id?: string;
          name?: string;
          capacity?: number;
          status?: TableStatus;
          created_at?: string;
          map_id?: string | null;
          shape?: TableShape;
          x?: number | null;
          y?: number | null;
          w?: number | null;
          h?: number | null;
          rotation?: number;
          path?: string | null;
          occupied_at?: string | null;
          zone_id?: string | null;
          qr_token?: string;
        };
        Relationships: [];
      };
      floor_maps: {
        Row: {
          id: string;
          name: string;
          width: number;
          height: number;
          elements: FloorMapElement[];
          sort_order: number;
          created_at: string;
          /** Off = no reservations, Trova posto or waitlist on its tables */
          bookable: boolean;
        };
        Insert: {
          id?: string;
          name: string;
          width: number;
          height: number;
          elements?: FloorMapElement[];
          sort_order?: number;
          created_at?: string;
          bookable?: boolean;
        };
        Update: {
          id?: string;
          name?: string;
          width?: number;
          height?: number;
          elements?: FloorMapElement[];
          sort_order?: number;
          created_at?: string;
          bookable?: boolean;
        };
        Relationships: [];
      };
      reservations: {
        // Tables live in reservation_tables (none = not assigned yet)
        Row: {
          id: string;
          customer_name: string;
          party_size: number;
          reserved_at: string;
          status: ReservationStatus;
          notes: string | null;
          created_at: string;
          phone: string | null;
          /** Requested table features (table_tags ids) */
          tag_ids: string[];
          /** Preferred room (floor map), null = anywhere */
          map_id: string | null;
          /** Bulk assignment never moves a locked booking */
          locked: boolean;
          /** Late / still-occupied alert put off ("Aspetta") until then */
          alert_snoozed_until: string | null;
        };
        Insert: {
          id?: string;
          customer_name: string;
          party_size: number;
          reserved_at: string;
          status?: ReservationStatus;
          notes?: string | null;
          created_at?: string;
          phone?: string | null;
          tag_ids?: string[];
          map_id?: string | null;
          locked?: boolean;
          alert_snoozed_until?: string | null;
        };
        Update: {
          id?: string;
          customer_name?: string;
          party_size?: number;
          reserved_at?: string;
          status?: ReservationStatus;
          notes?: string | null;
          created_at?: string;
          phone?: string | null;
          tag_ids?: string[];
          map_id?: string | null;
          locked?: boolean;
          alert_snoozed_until?: string | null;
        };
        Relationships: [];
      };
      reservation_tables: {
        Row: {
          reservation_id: string;
          table_id: string;
        };
        Insert: {
          reservation_id: string;
          table_id: string;
        };
        Update: {
          reservation_id?: string;
          table_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reservation_tables_reservation_id_fkey";
            columns: ["reservation_id"];
            referencedRelation: "reservations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reservation_tables_table_id_fkey";
            columns: ["table_id"];
            referencedRelation: "tables";
            referencedColumns: ["id"];
          },
        ];
      };
      waitlist: {
        Row: {
          id: string;
          customer_name: string;
          party_size: number;
          phone: string | null;
          tag_ids: string[];
          map_id: string | null;
          notes: string | null;
          status: WaitlistStatus;
          created_at: string;
          resolved_at: string | null;
          skip_until: string | null;
        };
        Insert: {
          id?: string;
          customer_name: string;
          party_size: number;
          phone?: string | null;
          tag_ids?: string[];
          map_id?: string | null;
          notes?: string | null;
          status?: WaitlistStatus;
          created_at?: string;
          resolved_at?: string | null;
          skip_until?: string | null;
        };
        Update: {
          id?: string;
          customer_name?: string;
          party_size?: number;
          phone?: string | null;
          tag_ids?: string[];
          map_id?: string | null;
          notes?: string | null;
          status?: WaitlistStatus;
          created_at?: string;
          resolved_at?: string | null;
          skip_until?: string | null;
        };
        Relationships: [];
      };
      floor_zones: {
        Row: {
          id: string;
          map_id: string;
          name: string;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          map_id: string;
          name: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          map_id?: string;
          name?: string;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      table_join_rules: {
        // One row per pair, table_a < table_b
        Row: {
          table_a: string;
          table_b: string;
          joinable: boolean;
        };
        Insert: {
          table_a: string;
          table_b: string;
          joinable: boolean;
        };
        Update: {
          table_a?: string;
          table_b?: string;
          joinable?: boolean;
        };
        Relationships: [];
      };
      ai_conversations: {
        // Assistente AI saved chats, one owner each
        Row: {
          id: string;
          user_id: string;
          title: string;
          /** false while the title is still the first words of the first message */
          titled: boolean;
          /** what the chat is working on (AiChatContext) */
          context: AiChatContext;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          titled?: boolean;
          context?: AiChatContext;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          titled?: boolean;
          context?: AiChatContext;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_conversations_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "app_users";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_messages: {
        Row: {
          id: string;
          conversation_id: string;
          role: "user" | "assistant";
          content: string;
          intent: string | null;
          model_ms: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          role: "user" | "assistant";
          content: string;
          intent?: string | null;
          model_ms?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          conversation_id?: string;
          role?: "user" | "assistant";
          content?: string;
          intent?: string | null;
          model_ms?: number | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey";
            columns: ["conversation_id"];
            referencedRelation: "ai_conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      qr_ordering_settings: {
        // Singleton (Ordina dal tavolo): exactly one row, primary key is the constant `true`.
        Row: {
          id: boolean;
          enabled: boolean;
          allow_variations: boolean;
          pay_full: boolean;
          pay_items: boolean;
          pay_even: boolean;
          public_url: string | null;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          enabled?: boolean;
          allow_variations?: boolean;
          pay_full?: boolean;
          pay_items?: boolean;
          pay_even?: boolean;
          public_url?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          enabled?: boolean;
          allow_variations?: boolean;
          pay_full?: boolean;
          pay_items?: boolean;
          pay_even?: boolean;
          public_url?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      qr_bridge_status: {
        // Singleton: the bridge's last contact with the guest app.
        Row: {
          id: boolean;
          last_contact_at: string | null;
          last_error: string | null;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          last_contact_at?: string | null;
          last_error?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          last_contact_at?: string | null;
          last_error?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      qr_payment_locks: {
        // Online payments in progress (copied by the bridge): the till won't charge these.
        Row: {
          order_id: string;
          item_ids: string[];
          whole_bill: boolean;
          locked_until: string;
          updated_at: string;
        };
        Insert: {
          order_id: string;
          item_ids?: string[];
          whole_bill?: boolean;
          locked_until: string;
          updated_at?: string;
        };
        Update: {
          order_id?: string;
          item_ids?: string[];
          whole_bill?: boolean;
          locked_until?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      qr_applied_rounds: {
        // Guest rounds already sent to the kitchen (bridge idempotency).
        Row: {
          round_id: string;
          order_id: string | null;
          result: unknown;
          applied_at: string;
        };
        Insert: {
          round_id: string;
          order_id?: string | null;
          result: unknown;
          applied_at?: string;
        };
        Update: {
          round_id?: string;
          order_id?: string | null;
          result?: unknown;
          applied_at?: string;
        };
        Relationships: [];
      };
      ai_settings: {
        // Singleton (Assistente AI prototype): exactly one row, primary key is the constant `true`.
        Row: {
          id: boolean;
          enabled: boolean;
          kitchen_late_minutes: number;
          bar_late_minutes: number;
          custom_dish_min_overlap: number;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          enabled?: boolean;
          kitchen_late_minutes?: number;
          bar_late_minutes?: number;
          custom_dish_min_overlap?: number;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          enabled?: boolean;
          kitchen_late_minutes?: number;
          bar_late_minutes?: number;
          custom_dish_min_overlap?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      smart_floor_settings: {
        // Singleton: exactly one row, primary key is the constant `true`.
        Row: {
          id: boolean;
          enabled: boolean;
          meal_minutes: number;
          buffer_minutes: number;
          late_after_minutes: number;
          occupied_warn_minutes: number;
          phone_required: boolean;
          overfill_seats: number;
          max_spare_seats: number;
          join_bonus_seats: number;
          join_distance: number;
          max_join_tables: number;
          finishing_category_ids: string[];
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          enabled?: boolean;
          meal_minutes?: number;
          buffer_minutes?: number;
          late_after_minutes?: number;
          occupied_warn_minutes?: number;
          phone_required?: boolean;
          overfill_seats?: number;
          max_spare_seats?: number;
          join_bonus_seats?: number;
          join_distance?: number;
          max_join_tables?: number;
          finishing_category_ids?: string[];
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          enabled?: boolean;
          meal_minutes?: number;
          buffer_minutes?: number;
          late_after_minutes?: number;
          occupied_warn_minutes?: number;
          phone_required?: boolean;
          overfill_seats?: number;
          max_spare_seats?: number;
          join_bonus_seats?: number;
          join_distance?: number;
          max_join_tables?: number;
          finishing_category_ids?: string[];
          updated_at?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          name: string;
          sort_order: number;
          /** Shown on the guest ordering menu */
          visible_online: boolean;
          /** Where every dish of the category prints (null = receipt only);
           * DB triggers copy it onto menu_items.target_printer_id */
          target_printer_id: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          sort_order?: number;
          visible_online?: boolean;
          target_printer_id?: string | null;
        };
        Update: {
          id?: string;
          name?: string;
          sort_order?: number;
          visible_online?: boolean;
          target_printer_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "categories_target_printer_id_fkey";
            columns: ["target_printer_id"];
            isOneToOne: false;
            referencedRelation: "printers";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_items: {
        Row: {
          id: string;
          category_id: string;
          name: string;
          price: number;
          is_available: boolean;
          sort_order: number;
          target_printer_id: string | null;
          codice: string | null;
          /** Printed on every slip and receipt as written; null = print `name` */
          print_name: string | null;
          /** True on the single row that IS the cover charge (at most one, enforced by a partial unique index) */
          is_coperto: boolean;
          /** Staff may add/remove ingredients on this dish in the POS */
          allows_variations: boolean;
          /** "Fuori menù" placeholder (one per category, AI prototype); the line's real name is order_items.custom_name */
          is_custom: boolean;
          /** Optional food cost of one portion (margin analytics) */
          cost: number | null;
          /** Guest-menu description */
          description: string | null;
          /** Planned dish photo; stored, not shown yet */
          photo_url: string | null;
          /** Shown on the guest ordering menu */
          visible_online: boolean;
        };
        Insert: {
          id?: string;
          category_id: string;
          name: string;
          price: number;
          is_available?: boolean;
          sort_order?: number;
          target_printer_id?: string | null;
          codice?: string | null;
          print_name?: string | null;
          is_coperto?: boolean;
          allows_variations?: boolean;
          is_custom?: boolean;
          cost?: number | null;
          description?: string | null;
          photo_url?: string | null;
          visible_online?: boolean;
        };
        Update: {
          id?: string;
          category_id?: string;
          name?: string;
          price?: number;
          is_available?: boolean;
          sort_order?: number;
          target_printer_id?: string | null;
          codice?: string | null;
          print_name?: string | null;
          is_coperto?: boolean;
          allows_variations?: boolean;
          is_custom?: boolean;
          cost?: number | null;
          description?: string | null;
          photo_url?: string | null;
          visible_online?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "menu_items_category_id_fkey";
            columns: ["category_id"];
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "menu_items_target_printer_id_fkey";
            columns: ["target_printer_id"];
            referencedRelation: "printers";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          id: string;
          table_id: string | null;
          order_type: OrderType;
          customer_name: string | null;
          subtable: string | null;
          status: OrderStatus;
          tax_rate: number;
          subtotal: number;
          tax: number;
          total: number;
          ticket_number: number;
          /** Per-night take-away sequence (null for dine-in) */
          delivery_number: number | null;
          /** When the customer said they would come for it (null = no promised time) */
          pickup_at: string | null;
          /** The take-away this one adds to; null = a customer's first order */
          parent_order_id: string | null;
          /** Guests on this check; drives the coperto line. Null = never asked (legacy rows, take-away) */
          covers: number | null;
          opened_by: string | null;
          opened_at: string;
          closed_at: string | null;
          /** Last pre-conto printed for this bill */
          preconto_at: string | null;
        };
        Insert: {
          id?: string;
          table_id?: string | null;
          order_type?: OrderType;
          customer_name?: string | null;
          subtable?: string | null;
          status?: OrderStatus;
          tax_rate?: number;
          subtotal?: number;
          tax?: number;
          total?: number;
          ticket_number?: number;
          delivery_number?: number | null;
          pickup_at?: string | null;
          parent_order_id?: string | null;
          covers?: number | null;
          opened_by?: string | null;
          opened_at?: string;
          closed_at?: string | null;
          preconto_at?: string | null;
        };
        Update: {
          id?: string;
          table_id?: string | null;
          order_type?: OrderType;
          customer_name?: string | null;
          subtable?: string | null;
          status?: OrderStatus;
          tax_rate?: number;
          subtotal?: number;
          tax?: number;
          total?: number;
          ticket_number?: number;
          delivery_number?: number | null;
          pickup_at?: string | null;
          parent_order_id?: string | null;
          covers?: number | null;
          opened_by?: string | null;
          opened_at?: string;
          closed_at?: string | null;
          preconto_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "orders_table_id_fkey";
            columns: ["table_id"];
            referencedRelation: "tables";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_opened_by_fkey";
            columns: ["opened_by"];
            referencedRelation: "app_users";
            referencedColumns: ["id"];
          },
        ];
      };
      delivery_counter: {
        Row: { singleton: boolean; last_reset_at: string };
        Insert: { singleton?: boolean; last_reset_at?: string };
        Update: { singleton?: boolean; last_reset_at?: string };
        Relationships: [];
      };
      delivery_labels: {
        Row: { id: string; name: string; created_at: string };
        Insert: { id?: string; name: string; created_at?: string };
        Update: { id?: string; name?: string; created_at?: string };
        Relationships: [];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          menu_item_id: string;
          quantity: number;
          unit_price: number;
          notes: string | null;
          paid_by_payment_id: string | null;
          fraction_of: number | null;
          /** Kitchen display bump time; null = still to prepare */
          ready_at: string | null;
          created_at: string;
          /** Free name of a "Fuori menù" line; prints instead of menu_items.name */
          custom_name: string | null;
          /** Who put the line on the bill: staff or a guest via QR */
          source: OrderItemSource;
          /** "Su misura" request snapshot (analytics only; null on other lines) */
          custom_spec: CustomSpec | null;
        };
        Insert: {
          id?: string;
          order_id: string;
          menu_item_id: string;
          quantity: number;
          unit_price: number;
          notes?: string | null;
          paid_by_payment_id?: string | null;
          fraction_of?: number | null;
          ready_at?: string | null;
          created_at?: string;
          custom_name?: string | null;
          source?: OrderItemSource;
          custom_spec?: CustomSpec | null;
        };
        Update: {
          id?: string;
          order_id?: string;
          menu_item_id?: string;
          quantity?: number;
          unit_price?: number;
          notes?: string | null;
          paid_by_payment_id?: string | null;
          fraction_of?: number | null;
          ready_at?: string | null;
          created_at?: string;
          custom_name?: string | null;
          source?: OrderItemSource;
          custom_spec?: CustomSpec | null;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_menu_item_id_fkey";
            columns: ["menu_item_id"];
            referencedRelation: "menu_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_paid_by_payment_id_fkey";
            columns: ["paid_by_payment_id"];
            referencedRelation: "order_payments";
            referencedColumns: ["id"];
          },
        ];
      };
      parked_orders: {
        Row: {
          id: string;
          table_id: string | null;
          subtable: string | null;
          order_id: string | null;
          lines: unknown;
          covers: number | null;
          parked_by: string | null;
          parked_name: string | null;
          parked_at: string;
          updated_at: string;
          claimed_by: string | null;
          claimed_name: string | null;
          seated_by_park: boolean;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      order_payments: {
        Row: {
          id: string;
          order_id: string;
          kind: PaymentKind;
          amount: number;
          created_by: string | null;
          created_at: string;
          /** Taken at the till or online (guest phone) */
          method: PaymentMethod;
          provider: string | null;
          provider_ref: string | null;
          /** Guest app payment id (online only), unique: one record per payment */
          external_id: string | null;
        };
        Insert: {
          id?: string;
          order_id: string;
          kind: PaymentKind;
          amount: number;
          created_by?: string | null;
          created_at?: string;
          method?: PaymentMethod;
          provider?: string | null;
          provider_ref?: string | null;
          external_id?: string | null;
        };
        Update: {
          id?: string;
          order_id?: string;
          kind?: PaymentKind;
          amount?: number;
          created_by?: string | null;
          created_at?: string;
          method?: PaymentMethod;
          provider?: string | null;
          provider_ref?: string | null;
          external_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "order_payments_order_id_fkey";
            columns: ["order_id"];
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_payments_created_by_fkey";
            columns: ["created_by"];
            referencedRelation: "app_users";
            referencedColumns: ["id"];
          },
        ];
      };
      table_tags: {
        Row: {
          id: string;
          name: string;
          created_at: string;
          /** A booking that asks for it never gets a table without it */
          is_mandatory: boolean;
        };
        Insert: {
          id?: string;
          name: string;
          created_at?: string;
          is_mandatory?: boolean;
        };
        Update: {
          id?: string;
          name?: string;
          created_at?: string;
          is_mandatory?: boolean;
        };
        Relationships: [];
      };
      table_tag_links: {
        Row: {
          table_id: string;
          tag_id: string;
        };
        Insert: {
          table_id: string;
          tag_id: string;
        };
        Update: {
          table_id?: string;
          tag_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "table_tag_links_table_id_fkey";
            columns: ["table_id"];
            referencedRelation: "tables";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "table_tag_links_tag_id_fkey";
            columns: ["tag_id"];
            referencedRelation: "table_tags";
            referencedColumns: ["id"];
          },
        ];
      };
      ingredients: {
        Row: {
          id: string;
          name: string;
          is_available: boolean;
          /** What it costs to ADD this to a dish; 0 = free. Removals never deduct. */
          price: number;
          created_at: string;
          /** Optional cost of one portion when added (margin analytics) */
          cost: number | null;
        };
        Insert: {
          id?: string;
          name: string;
          is_available?: boolean;
          price?: number;
          created_at?: string;
          cost?: number | null;
        };
        Update: {
          id?: string;
          name?: string;
          is_available?: boolean;
          price?: number;
          created_at?: string;
          cost?: number | null;
        };
        Relationships: [];
      };
      line_notes: {
        Row: {
          id: string;
          /** Preset kitchen instruction ("Ben cotta", "Prima"); never a comma,
           * since picked notes are stored comma-joined in order_items.notes */
          name: string;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      line_note_categories: {
        Row: {
          /** A note with rows here is offered only on dishes of these
           * categories; a note with none is offered everywhere */
          note_id: string;
          category_id: string;
        };
        Insert: {
          note_id: string;
          category_id: string;
        };
        Update: {
          note_id?: string;
          category_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "line_note_categories_note_id_fkey";
            columns: ["note_id"];
            isOneToOne: false;
            referencedRelation: "line_notes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "line_note_categories_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_item_ingredients: {
        Row: {
          menu_item_id: string;
          ingredient_id: string;
        };
        Insert: {
          menu_item_id: string;
          ingredient_id: string;
        };
        Update: {
          menu_item_id?: string;
          ingredient_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menu_item_ingredients_menu_item_id_fkey";
            columns: ["menu_item_id"];
            referencedRelation: "menu_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "menu_item_ingredients_ingredient_id_fkey";
            columns: ["ingredient_id"];
            referencedRelation: "ingredients";
            referencedColumns: ["id"];
          },
        ];
      };
      order_item_modifiers: {
        // name/price_adjustment are order-time snapshots; ingredient_id is
        // informational only and nulls out if the pantry row is deleted.
        // price_adjustment is the list price of an ADDITION and is never
        // negative — removals carry is_removal and cost exactly 0 (both
        // enforced by check constraints).
        Row: {
          id: string;
          order_item_id: string;
          ingredient_id: string | null;
          name: string;
          price_adjustment: number;
          is_removal: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          order_item_id: string;
          ingredient_id?: string | null;
          name: string;
          price_adjustment: number;
          is_removal?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          order_item_id?: string;
          ingredient_id?: string | null;
          name?: string;
          price_adjustment?: number;
          is_removal?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_item_modifiers_order_item_id_fkey";
            columns: ["order_item_id"];
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_modifiers_ingredient_id_fkey";
            columns: ["ingredient_id"];
            referencedRelation: "ingredients";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          id: string;
          sender_id: string;
          recipient_id: string | null;
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          sender_id: string;
          recipient_id?: string | null;
          body: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          sender_id?: string;
          recipient_id?: string | null;
          body?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            referencedRelation: "app_users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_recipient_id_fkey";
            columns: ["recipient_id"];
            referencedRelation: "app_users";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_reads: {
        Row: {
          user_id: string;
          conversation: string;
          last_read_at: string;
        };
        Insert: {
          user_id: string;
          conversation: string;
          last_read_at?: string;
        };
        Update: {
          user_id?: string;
          conversation?: string;
          last_read_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_reads_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "app_users";
            referencedColumns: ["id"];
          },
        ];
      };
      printers: {
        Row: {
          id: string;
          name: string;
          local_ip: string;
          port: number;
          paper_size: PaperSize;
          printer_type: PrinterType;
          is_active: boolean;
          print_prices: boolean;
          print_grand_total: boolean;
          print_legal_footer: boolean;
          header_text: string;
          footer_text: string;
          extra_feed_lines: number;
          /** null = built-in standard layout from the legacy options above */
          comanda_template_id: string | null;
          conto_template_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          local_ip: string;
          port?: number;
          paper_size?: PaperSize;
          printer_type: PrinterType;
          is_active?: boolean;
          print_prices?: boolean;
          print_grand_total?: boolean;
          print_legal_footer?: boolean;
          header_text?: string;
          footer_text?: string;
          extra_feed_lines?: number;
          comanda_template_id?: string | null;
          conto_template_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          local_ip?: string;
          port?: number;
          paper_size?: PaperSize;
          printer_type?: PrinterType;
          is_active?: boolean;
          print_prices?: boolean;
          print_grand_total?: boolean;
          print_legal_footer?: boolean;
          header_text?: string;
          footer_text?: string;
          extra_feed_lines?: number;
          comanda_template_id?: string | null;
          conto_template_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      table_links: {
        Row: {
          id: string;
          /** Members sharing a group are linked bills */
          group_id: string;
          table_id: string;
          /** null = whole-table member (covers every open bill on the table) */
          subtable: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          table_id: string;
          subtable?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          group_id?: string;
          table_id?: string;
          subtable?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      print_templates: {
        Row: {
          id: string;
          name: string;
          kind: PrintTemplateKind;
          paper_size: PaperSize;
          /** Block list — shape in src/lib/printing/template.ts */
          blocks: unknown;
          feed_lines: number;
          cut: boolean;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          kind: PrintTemplateKind;
          paper_size?: PaperSize;
          blocks?: unknown;
          feed_lines?: number;
          cut?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          kind?: PrintTemplateKind;
          paper_size?: PaperSize;
          blocks?: unknown;
          feed_lines?: number;
          cut?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      restaurant_settings: {
        // Singleton: exactly one row, primary key is the constant `true`.
        Row: {
          id: boolean;
          business_name: string;
          address: string;
          vat_number: string;
          phone: string;
          receipt_greeting: string;
          legal_footer: string;
          /** Width of one take-away pickup slot, in minutes */
          takeaway_slot_minutes: number;
          /** Take-away service window, "HH:mm" */
          takeaway_service_start: string;
          takeaway_service_end: string;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          business_name?: string;
          address?: string;
          vat_number?: string;
          phone?: string;
          receipt_greeting?: string;
          legal_footer?: string;
          takeaway_slot_minutes?: number;
          takeaway_service_start?: string;
          takeaway_service_end?: string;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          business_name?: string;
          address?: string;
          vat_number?: string;
          phone?: string;
          receipt_greeting?: string;
          legal_footer?: string;
          takeaway_slot_minutes?: number;
          takeaway_service_start?: string;
          takeaway_service_end?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      takeaway_category_limits: {
        // One rule per category; the primary key is the category itself.
        Row: {
          category_id: string;
          max_items: number;
          window_minutes: number;
          is_active: boolean;
          updated_at: string;
        };
        Insert: {
          category_id: string;
          max_items: number;
          window_minutes: number;
          is_active?: boolean;
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          max_items?: number;
          window_minutes?: number;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "takeaway_category_limits_category_id_fkey";
            columns: ["category_id"];
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      print_jobs: {
        // payload is bytea: PostgREST expects/returns it hex-encoded ("\x1b40…")
        Row: {
          id: string;
          printer_id: string;
          order_id: string | null;
          payload: string;
          status: PrintJobStatus;
          attempts: number;
          last_error: string | null;
          created_at: string;
          sent_at: string | null;
          kind: PrintJobKind;
          label: string | null;
          hold_reason: string | null;
        };
        Insert: {
          id?: string;
          printer_id: string;
          order_id?: string | null;
          payload: string;
          status?: PrintJobStatus;
          attempts?: number;
          last_error?: string | null;
          created_at?: string;
          sent_at?: string | null;
          kind?: PrintJobKind;
          label?: string | null;
          hold_reason?: string | null;
        };
        Update: {
          id?: string;
          printer_id?: string;
          order_id?: string | null;
          payload?: string;
          status?: PrintJobStatus;
          attempts?: number;
          last_error?: string | null;
          created_at?: string;
          sent_at?: string | null;
          kind?: PrintJobKind;
          label?: string | null;
          hold_reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "print_jobs_printer_id_fkey";
            columns: ["printer_id"];
            referencedRelation: "printers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "print_jobs_order_id_fkey";
            columns: ["order_id"];
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      roles: {
        Row: {
          id: string;
          name: string;
          permissions: string[];
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          permissions?: string[];
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          permissions?: string[];
          created_at?: string;
        };
        Relationships: [];
      };
      app_users: {
        // pin_hash exists in the DB but is not selectable via the API
        Row: {
          id: string;
          name: string;
          role_id: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: never; // users are created via the create_app_user function
        Update: {
          name?: string;
          role_id?: string;
          is_active?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "app_users_role_id_fkey";
            columns: ["role_id"];
            referencedRelation: "roles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      verify_user_pin: {
        Args: { p_user_id: string; p_pin: string };
        Returns: boolean;
      };
      create_app_user: {
        Args: { p_name: string; p_role_id: string; p_pin: string };
        Returns: string;
      };
      set_user_pin: {
        Args: { p_user_id: string; p_pin: string };
        Returns: undefined;
      };
      link_tables: {
        Args: { a_table: string; a_sub: string | null; b_table: string; b_sub: string | null };
        Returns: undefined;
      };
      unlink_table: {
        Args: { p_table: string; p_sub: string | null };
        Returns: undefined;
      };
      save_floor_map_layout: {
        Args: {
          p_map_id: string;
          p_tables: (
            | ({ id: string; placed: boolean } & Partial<{
                shape: TableShape;
                x: number;
                y: number;
                w: number;
                h: number;
                rotation: number;
                path: string | null;
              }>)
            | {
                /** A table drawn in the editor, created by this save */
                new: true;
                /** Draft key, echoed back with the new id */
                key: string;
                name: string;
                capacity: number;
                tag_ids: string[];
                shape: TableShape;
                x: number;
                y: number;
                w: number;
                h: number;
                rotation: number;
                path: string | null;
              }
          )[];
          p_elements?: FloorMapElement[] | null;
          p_width?: number | null;
          p_height?: number | null;
        };
        /** draft key → id of each table the save created */
        Returns: Record<string, string>;
      };
      save_reservation: {
        Args: {
          p: {
            id?: string;
            customer_name?: string;
            party_size?: number;
            reserved_at?: string;
            phone?: string | null;
            notes?: string | null;
            tag_ids?: string[];
            map_id?: string | null;
            locked?: boolean;
            status?: ReservationStatus;
          };
          /** null/absent = leave the tables alone, [] = unassign */
          p_table_ids?: string[] | null;
        };
        Returns: string;
      };
      assign_reservations: {
        Args: { p: { id: string; table_ids: string[] }[] };
        Returns: undefined;
      };
      park_order: {
        Args: {
          p_table: string | null;
          p_sub: string | null;
          p_order: string | null;
          p_lines: unknown;
          p_covers: number | null;
          p_by: string | null;
          p_device: string;
          p_name: string | null;
          p_keep: boolean;
          p_claim: string | null;
        };
        Returns: Database["public"]["Tables"]["parked_orders"]["Row"];
      };
      claim_parked_order: {
        Args: {
          p_id: string;
          p_device: string;
          p_name: string | null;
          p_force: boolean;
        };
        Returns: Database["public"]["Tables"]["parked_orders"]["Row"][];
      };
      discard_parked: {
        Args: { p_id: string; p_device: string | null };
        Returns: undefined;
      };
      move_order_items: {
        Args: {
          p_from_order: string;
          p_items: { id: string; quantity: number }[];
          p_to_table: string;
          p_to_sub: string | null;
          p_user: string | null;
        };
        Returns: {
          order_id: string;
          moved_item_ids: string[];
          merged: boolean;
          source_closed: boolean;
          covers: number | null;
        };
      };
    };
    Enums: {
      table_status: TableStatus;
      order_status: OrderStatus;
      order_type: OrderType;
      reservation_status: ReservationStatus;
      printer_type: PrinterType;
      paper_size: PaperSize;
      print_job_status: PrintJobStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}

// Convenience row aliases for app code
export type RestaurantTable = Database["public"]["Tables"]["tables"]["Row"];
export type FloorMap = Database["public"]["Tables"]["floor_maps"]["Row"];
export type ReservationRow = Database["public"]["Tables"]["reservations"]["Row"];
/** A reservation with the tables it holds ([] = not assigned yet) */
export type Reservation = ReservationRow & { table_ids: string[] };
export type WaitlistEntry = Database["public"]["Tables"]["waitlist"]["Row"];
export type TableJoinRule = Database["public"]["Tables"]["table_join_rules"]["Row"];
export type FloorZone = Database["public"]["Tables"]["floor_zones"]["Row"];
export type AiSettings = Database["public"]["Tables"]["ai_settings"]["Row"];
export type QrOrderingSettings = Database["public"]["Tables"]["qr_ordering_settings"]["Row"];
export type QrBridgeStatus = Database["public"]["Tables"]["qr_bridge_status"]["Row"];
export type AiConversation = Database["public"]["Tables"]["ai_conversations"]["Row"];
export type AiMessage = Database["public"]["Tables"]["ai_messages"]["Row"];
export type SmartFloorSettings =
  Database["public"]["Tables"]["smart_floor_settings"]["Row"];
export type Category = Database["public"]["Tables"]["categories"]["Row"];
export type MenuItem = Database["public"]["Tables"]["menu_items"]["Row"];
export type Order = Database["public"]["Tables"]["orders"]["Row"];
export type OrderItem = Database["public"]["Tables"]["order_items"]["Row"];
export type OrderPayment = Database["public"]["Tables"]["order_payments"]["Row"];
export type Role = Database["public"]["Tables"]["roles"]["Row"];
export type AppUser = Database["public"]["Tables"]["app_users"]["Row"];
export type TableTag = Database["public"]["Tables"]["table_tags"]["Row"];
export type LineNote = Database["public"]["Tables"]["line_notes"]["Row"];
export type LineNoteCategory =
  Database["public"]["Tables"]["line_note_categories"]["Row"];
export type Ingredient = Database["public"]["Tables"]["ingredients"]["Row"];
export type OrderItemModifier =
  Database["public"]["Tables"]["order_item_modifiers"]["Row"];
export type ChatMessage = Database["public"]["Tables"]["messages"]["Row"];
export type ChatRead = Database["public"]["Tables"]["chat_reads"]["Row"];
export type Printer = Database["public"]["Tables"]["printers"]["Row"];
export type RestaurantSettings =
  Database["public"]["Tables"]["restaurant_settings"]["Row"];
export type PrintJob = Database["public"]["Tables"]["print_jobs"]["Row"];
export type TableLink = Database["public"]["Tables"]["table_links"]["Row"];
export type PrintTemplateRow =
  Database["public"]["Tables"]["print_templates"]["Row"];
export type TakeawayCategoryLimit =
  Database["public"]["Tables"]["takeaway_category_limits"]["Row"];
