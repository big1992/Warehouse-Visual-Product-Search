export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole =
  | "ADMIN"
  | "WAREHOUSE_MANAGER"
  | "INVENTORY"
  | "PICKER"
  | "PACKER"
  | "VIEWER";

export type ProductImageType = "FRONT" | "BACK" | "SIDE" | "TOP" | "PACKAGING" | "OTHER";
export type InventoryTransactionType = "RECEIVE" | "PICK" | "PACK" | "RETURN" | "TRANSFER_IN" | "TRANSFER_OUT" | "ADJUST_IN" | "ADJUST_OUT" | "DAMAGED";
export type SearchMode = "BARCODE" | "VISUAL";
export type SearchOutcome = "EXACT_MATCH" | "CANDIDATES" | "NO_MATCH";
export type OrderStatus = "PENDING" | "PICKING" | "PICKED" | "PACKING" | "PACKED" | "CANCELLED";
export type TaskStatus = "PENDING" | "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          role: UserRole;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          role?: UserRole;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: { display_name?: string | null; updated_at?: string };
        Relationships: [];
      };
      products: {
        Row: {
          id: string;
          sku: string;
          barcode: string | null;
          name: string;
          description: string | null;
          brand: string | null;
          category: string | null;
          model: string | null;
          color: string | null;
          size: string | null;
          unit: string;
          weight: number | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          sku: string;
          barcode?: string | null;
          name: string;
          description?: string | null;
          brand?: string | null;
          category?: string | null;
          model?: string | null;
          color?: string | null;
          size?: string | null;
          unit?: string;
          weight?: number | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["products"]["Insert"]>;
        Relationships: [];
      };
      product_images: {
        Row: {
          id: string;
          product_id: string;
          storage_path: string;
          image_type: ProductImageType;
          is_primary: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          product_id: string;
          storage_path: string;
          image_type?: ProductImageType;
          is_primary?: boolean;
          created_at?: string;
        };
        Update: { image_type?: ProductImageType; is_primary?: boolean };
        Relationships: [];
      };
      embedding_models: {
        Row: { id: string; model_name: string; model_version: string; vector_dimension: number; preprocessing_version: string; quantization: string; is_active: boolean; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      product_image_embeddings: {
        Row: { id: string; product_id: string; image_id: string; embedding_model_id: string; embedding: string; created_at: string; updated_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      visual_search_logs: {
        Row: { id: string; user_id: string; parent_search_id: string | null; embedding_model_id: string | null; search_mode: SearchMode; outcome: SearchOutcome; barcode_value: string | null; query_image_path: null; top_result_product_id: string | null; selected_product_id: string | null; top_similarity: number | null; result_snapshot: Json[]; preprocessing_ms: number | null; embedding_ms: number | null; vector_search_ms: number | null; confirmed_at: string | null; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      orders: {
        Row: { id: string; order_no: string; status: OrderStatus; external_source: string | null; external_reference: string | null; created_at: string; updated_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      order_items: {
        Row: { id: string; order_id: string; product_id: string; quantity: number; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      picking_tasks: {
        Row: { id: string; order_id: string; creation_request_id: string; status: TaskStatus; assigned_to: string | null; started_at: string | null; completed_at: string | null; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      picking_items: {
        Row: { id: string; picking_task_id: string; order_item_id: string; product_id: string; location_id: string; required_quantity: number; picked_quantity: number; completion_request_id: string | null; completed_at: string | null };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      packing_tasks: {
        Row: { id: string; order_id: string; creation_request_id: string; status: TaskStatus; assigned_to: string | null; started_at: string | null; completed_at: string | null; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      packing_items: {
        Row: { id: string; packing_task_id: string; order_item_id: string; product_id: string; required_quantity: number; packed_quantity: number; completion_request_id: string | null; completed_at: string | null };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      audit_logs: {
        Row: { id: string; user_id: string | null; action: string; entity_type: string; entity_id: string | null; old_value: Json | null; new_value: Json | null; metadata: Json | null; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      warehouses: {
        Row: { id: string; code: string; name: string; is_active: boolean; created_at: string };
        Insert: { id?: string; code: string; name: string; is_active?: boolean; created_at?: string };
        Update: { code?: string; name?: string; is_active?: boolean };
        Relationships: [];
      };
      warehouse_locations: {
        Row: { id: string; warehouse_id: string; zone: string | null; rack: string | null; shelf: string | null; bin: string | null; location_code: string; is_active: boolean; created_at: string };
        Insert: { id?: string; warehouse_id: string; zone?: string | null; rack?: string | null; shelf?: string | null; bin?: string | null; location_code: string; is_active?: boolean; created_at?: string };
        Update: { zone?: string | null; rack?: string | null; shelf?: string | null; bin?: string | null; location_code?: string; is_active?: boolean };
        Relationships: [];
      };
      inventory: {
        Row: { id: string; product_id: string; location_id: string; quantity: number; updated_at: string };
        Insert: { id?: string; product_id: string; location_id: string; quantity?: number; updated_at?: string };
        Update: { quantity?: number; updated_at?: string };
        Relationships: [];
      };
      inventory_transactions: {
        Row: { id: string; product_id: string; location_id: string | null; transaction_type: InventoryTransactionType; quantity: number; reference_type: string | null; reference_id: string | null; created_by: string | null; metadata: Json | null; created_at: string };
        Insert: { id?: string; product_id: string; location_id?: string | null; transaction_type: InventoryTransactionType; quantity: number; reference_type?: string | null; reference_id?: string | null; created_by?: string | null; metadata?: Json | null; created_at?: string };
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_active_embedding_model: {
        Args: Record<string, never>;
        Returns: { id: string; model_name: string; model_version: string; vector_dimension: number; preprocessing_version: string; quantization: string }[];
      };
      upsert_product_image_embedding: {
        Args: { p_product_id: string; p_image_id: string; p_embedding_model_id: string; p_embedding: number[] };
        Returns: { image_id: string; indexed_at: string }[];
      };
      match_product_images: {
        Args: { p_query_embedding: number[]; p_embedding_model_id: string; p_match_threshold?: number; p_match_count?: number };
        Returns: { product_id: string; sku: string; name: string; primary_image_id: string | null; matched_image_id: string; similarity: number }[];
      };
      lookup_product_by_barcode: {
        Args: { p_search_id: string; p_barcode: string };
        Returns: { search_id: string; product_id: string | null; sku: string | null; barcode: string; name: string | null; primary_image_id: string | null; found: boolean }[];
      };
      search_and_log_product_images: {
        Args: { p_search_id: string; p_query_embedding: number[]; p_embedding_model_id: string; p_preprocessing_ms: number; p_embedding_ms: number; p_parent_search_id?: string | null; p_match_threshold?: number; p_match_count?: number };
        Returns: { search_id: string; product_id: string; sku: string; name: string; primary_image_id: string | null; matched_image_id: string; similarity: number }[];
      };
      confirm_search_result: {
        Args: { p_search_id: string; p_product_id: string };
        Returns: { search_id: string; selected_product_id: string; confirmed_at: string; already_confirmed: boolean }[];
      };
      create_picking_task: {
        Args: { p_request_id: string; p_order_no: string; p_items: Json; p_assigned_to?: string | null };
        Returns: { task_id: string; order_id: string; status: TaskStatus; created: boolean }[];
      };
      assign_picking_task: {
        Args: { p_task_id: string; p_picker_id: string };
        Returns: { task_id: string; status: TaskStatus; assigned_to: string; changed: boolean }[];
      };
      accept_picking_task: {
        Args: { p_task_id: string };
        Returns: { task_id: string; status: TaskStatus; assigned_to: string; started_at: string; changed: boolean }[];
      };
      confirm_pick_item: {
        Args: { p_request_id: string; p_item_id: string; p_location_code: string; p_product_code: string; p_quantity: number };
        Returns: { item_id: string; task_id: string; picked_quantity: number; inventory_quantity: number; task_status: TaskStatus; applied: boolean }[];
      };
      get_picking_queue: {
        Args: Record<string, never>;
        Returns: { task_id: string; order_id: string; order_no: string; status: TaskStatus; assigned_to: string | null; created_at: string; item_count: number; completed_item_count: number }[];
      };
      create_packing_task: {
        Args: { p_request_id: string; p_order_id: string; p_assigned_to?: string | null };
        Returns: { task_id: string; order_id: string; status: TaskStatus; created: boolean }[];
      };
      assign_packing_task: {
        Args: { p_task_id: string; p_packer_id: string };
        Returns: { task_id: string; status: TaskStatus; assigned_to: string; changed: boolean }[];
      };
      accept_packing_task: {
        Args: { p_task_id: string; p_order_no: string };
        Returns: { task_id: string; status: TaskStatus; assigned_to: string; started_at: string; changed: boolean }[];
      };
      confirm_pack_item: {
        Args: { p_request_id: string; p_item_id: string; p_product_code: string; p_quantity: number };
        Returns: { item_id: string; task_id: string; packed_quantity: number; task_status: TaskStatus; applied: boolean }[];
      };
      get_packing_queue: {
        Args: Record<string, never>;
        Returns: { task_id: string; order_id: string; order_no: string; status: TaskStatus; assigned_to: string | null; created_at: string; item_count: number; completed_item_count: number }[];
      };
      get_dashboard_metrics: {
        Args: { p_low_stock_threshold?: number };
        Returns: {
          orders_today: number;
          picking_waiting: number;
          picking_active: number;
          packing_waiting: number;
          packing_active: number;
          packed_today: number;
          active_product_count: number;
          total_stock: number;
          low_stock_product_count: number;
          out_of_stock_product_count: number;
          visual_searches_today: number;
          visual_confirmations_today: number;
          visual_confirmation_rate: number;
        }[];
      };
      get_audit_page: {
        Args: {
          p_limit?: number;
          p_before_created_at?: string | null;
          p_before_id?: string | null;
          p_action?: string | null;
          p_entity_type?: string | null;
        };
        Returns: Database["public"]["Tables"]["audit_logs"]["Row"][];
      };
      receive_stock: {
        Args: { p_product_id: string; p_location_id: string; p_quantity: number; p_request_id: string; p_note?: string | null };
        Returns: { product_id: string; location_id: string; quantity: number; applied: boolean }[];
      };
      adjust_stock: {
        Args: { p_product_id: string; p_location_id: string; p_quantity_delta: number; p_request_id: string; p_note: string };
        Returns: { product_id: string; location_id: string; quantity: number; applied: boolean }[];
      };
      transfer_stock: {
        Args: { p_product_id: string; p_source_location_id: string; p_destination_location_id: string; p_quantity: number; p_request_id: string; p_note?: string | null };
        Returns: { product_id: string; source_location_id: string; destination_location_id: string; source_quantity: number; destination_quantity: number; applied: boolean }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
