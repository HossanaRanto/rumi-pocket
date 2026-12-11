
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
            "balance_fixes": {
                  Row: {
                    "counted": number,"created_at": string,"diff": number,"expected": number,"fixed_on": string,"id": string,"month": string,"platform_id": string,"pocket_id": string,"transaction_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "counted": number,"created_at"?: string,"diff": number,"expected": number,"fixed_on": string,"id"?: string,"month": string,"platform_id": string,"pocket_id": string,"transaction_id"?: string | null
                  }
                  Update: {
                    "counted"?: number,"created_at"?: string,"diff"?: number,"expected"?: number,"fixed_on"?: string,"id"?: string,"month"?: string,"platform_id"?: string,"pocket_id"?: string,"transaction_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "balance_fixes_platform_id_fkey"
      columns: ["platform_id"]
isOneToOne: false
      referencedRelation: "platform_balances"
      referencedColumns: ["platform_id"]
    },{
      foreignKeyName: "balance_fixes_platform_id_fkey"
      columns: ["platform_id"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "balance_fixes_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "balance_fixes_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"budget_items": {
                  Row: {
                    "budget_id": string,"category_id": string | null,"created_at": string,"id": string,"name": string,"parent_id": string | null,"planned_amount": number,"planned_on": string | null,"pocket_id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_id": string,"category_id"?: string | null,"created_at"?: string,"id"?: string,"name": string,"parent_id"?: string | null,"planned_amount"?: number,"planned_on"?: string | null,"pocket_id": string,"sort_order"?: number
                  }
                  Update: {
                    "budget_id"?: string,"category_id"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"parent_id"?: string | null,"planned_amount"?: number,"planned_on"?: string | null,"pocket_id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "budget_items_budget_id_fkey"
      columns: ["budget_id"]
isOneToOne: false
      referencedRelation: "budgets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budget_items_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budget_items_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "budget_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budget_items_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    }
                  ]
                },"budgets": {
                  Row: {
                    "created_at": string,"id": string,"month": string,"note": string | null,"platform_id": string,"pocket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"month": string,"note"?: string | null,"platform_id": string,"pocket_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"month"?: string,"note"?: string | null,"platform_id"?: string,"pocket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budgets_platform_id_fkey"
      columns: ["platform_id"]
isOneToOne: false
      referencedRelation: "platform_balances"
      referencedColumns: ["platform_id"]
    },{
      foreignKeyName: "budgets_platform_id_fkey"
      columns: ["platform_id"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budgets_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "color": string,"created_at": string,"id": string,"kind": Database["public"]['Enums']["category_kind"],"name": string,"parent_id": string | null,"pocket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["category_kind"],"name": string,"parent_id"?: string | null,"pocket_id": string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["category_kind"],"name"?: string,"parent_id"?: string | null,"pocket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categories_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    }
                  ]
                },"debts": {
                  Row: {
                    "budget_item_id": string | null,"closed": boolean,"counterparty": string,"created_at": string,"currency": string,"direction": Database["public"]['Enums']["debt_direction"],"due_on": string | null,"id": string,"note": string | null,"pocket_id": string,"principal": number,"repay_amount": number | null,"repay_method": Database["public"]['Enums']["repay_method"],"repay_months": number | null,"repay_percent": number | null,"repay_platform_id": string | null,"repay_start": string | null,"started_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_item_id"?: string | null,"closed"?: boolean,"counterparty": string,"created_at"?: string,"currency": string,"direction": Database["public"]['Enums']["debt_direction"],"due_on"?: string | null,"id"?: string,"note"?: string | null,"pocket_id": string,"principal": number,"repay_amount"?: number | null,"repay_method"?: Database["public"]['Enums']["repay_method"],"repay_months"?: number | null,"repay_percent"?: number | null,"repay_platform_id"?: string | null,"repay_start"?: string | null,"started_on"?: string
                  }
                  Update: {
                    "budget_item_id"?: string | null,"closed"?: boolean,"counterparty"?: string,"created_at"?: string,"currency"?: string,"direction"?: Database["public"]['Enums']["debt_direction"],"due_on"?: string | null,"id"?: string,"note"?: string | null,"pocket_id"?: string,"principal"?: number,"repay_amount"?: number | null,"repay_method"?: Database["public"]['Enums']["repay_method"],"repay_months"?: number | null,"repay_percent"?: number | null,"repay_platform_id"?: string | null,"repay_start"?: string | null,"started_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "debts_budget_item_id_fkey"
      columns: ["budget_item_id"]
isOneToOne: false
      referencedRelation: "budget_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "debts_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "debts_repay_platform_id_fkey"
      columns: ["repay_platform_id"]
isOneToOne: false
      referencedRelation: "platform_balances"
      referencedColumns: ["platform_id"]
    },{
      foreignKeyName: "debts_repay_platform_id_fkey"
      columns: ["repay_platform_id"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["id"]
    }
                  ]
                },"exchange_rates": {
                  Row: {
                    "currency": string,"pocket_id": string,"rate_to_base": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "currency": string,"pocket_id": string,"rate_to_base": number,"updated_at"?: string
                  }
                  Update: {
                    "currency"?: string,"pocket_id"?: string,"rate_to_base"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exchange_rates_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    }
                  ]
                },"expected_payments": {
                  Row: {
                    "amount": number,"category_id": string | null,"created_at": string,"expected_on": string,"id": string,"note": string | null,"payer": string | null,"platform_id": string,"pocket_id": string,"status": Database["public"]['Enums']["expected_status"],"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"category_id"?: string | null,"created_at"?: string,"expected_on": string,"id"?: string,"note"?: string | null,"payer"?: string | null,"platform_id": string,"pocket_id": string,"status"?: Database["public"]['Enums']["expected_status"],"title": string
                  }
                  Update: {
                    "amount"?: number,"category_id"?: string | null,"created_at"?: string,"expected_on"?: string,"id"?: string,"note"?: string | null,"payer"?: string | null,"platform_id"?: string,"pocket_id"?: string,"status"?: Database["public"]['Enums']["expected_status"],"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expected_payments_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expected_payments_platform_id_fkey"
      columns: ["platform_id"]
isOneToOne: false
      referencedRelation: "platform_balances"
      referencedColumns: ["platform_id"]
    },{
      foreignKeyName: "expected_payments_platform_id_fkey"
      columns: ["platform_id"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expected_payments_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    }
                  ]
                },"month_closings": {
                  Row: {
                    "closed_by": string | null,"created_at": string,"fixed_on": string,"month": string,"note": string | null,"pocket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_by"?: string | null,"created_at"?: string,"fixed_on": string,"month": string,"note"?: string | null,"pocket_id": string
                  }
                  Update: {
                    "closed_by"?: string | null,"created_at"?: string,"fixed_on"?: string,"month"?: string,"note"?: string | null,"pocket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "month_closings_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_reads": {
                  Row: {
                    "key": string,"read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"read_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "key"?: string,"read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platforms": {
                  Row: {
                    "archived": boolean,"color": string,"created_at": string,"currency": string,"id": string,"kind": Database["public"]['Enums']["platform_kind"],"name": string,"opening_balance": number,"pocket_id": string,"purpose": Database["public"]['Enums']["platform_purpose"],"sort_order": number,"weekly_limit": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"color"?: string,"created_at"?: string,"currency": string,"id"?: string,"kind"?: Database["public"]['Enums']["platform_kind"],"name": string,"opening_balance"?: number,"pocket_id": string,"purpose"?: Database["public"]['Enums']["platform_purpose"],"sort_order"?: number,"weekly_limit"?: number | null
                  }
                  Update: {
                    "archived"?: boolean,"color"?: string,"created_at"?: string,"currency"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["platform_kind"],"name"?: string,"opening_balance"?: number,"pocket_id"?: string,"purpose"?: Database["public"]['Enums']["platform_purpose"],"sort_order"?: number,"weekly_limit"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "platforms_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    }
                  ]
                },"pocket_members": {
                  Row: {
                    "created_at": string,"pocket_id": string,"role": Database["public"]['Enums']["pocket_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"pocket_id": string,"role": Database["public"]['Enums']["pocket_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"pocket_id"?: string,"role"?: Database["public"]['Enums']["pocket_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pocket_members_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    }
                  ]
                },"pocket_plans": {
                  Row: {
                    "emergency_months": number,"invest_share_pct": number,"pocket_id": string,"safety_floor": number | null,"save_goal_pct": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "emergency_months"?: number,"invest_share_pct"?: number,"pocket_id": string,"safety_floor"?: number | null,"save_goal_pct"?: number,"updated_at"?: string
                  }
                  Update: {
                    "emergency_months"?: number,"invest_share_pct"?: number,"pocket_id"?: string,"safety_floor"?: number | null,"save_goal_pct"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pocket_plans_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: true
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    }
                  ]
                },"pockets": {
                  Row: {
                    "base_currency": string,"created_at": string,"id": string,"name": string,"owner_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_currency"?: string,"created_at"?: string,"id"?: string,"name": string,"owner_id"?: string
                  }
                  Update: {
                    "base_currency"?: string,"created_at"?: string,"id"?: string,"name"?: string,"owner_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"email": string,"full_name": string | null,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"email": string,"full_name"?: string | null,"id": string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"email"?: string,"full_name"?: string | null,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"transactions": {
                  Row: {
                    "amount": number,"budget_item_id": string | null,"category_id": string | null,"created_at": string,"created_by": string | null,"debt_amount": number | null,"debt_id": string | null,"description": string | null,"expected_payment_id": string | null,"id": string,"kind": Database["public"]['Enums']["tx_kind"],"occurred_on": string,"platform_id": string | null,"pocket_id": string,"transfer_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"budget_item_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"debt_amount"?: number | null,"debt_id"?: string | null,"description"?: string | null,"expected_payment_id"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["tx_kind"],"occurred_on"?: string,"platform_id"?: string | null,"pocket_id": string,"transfer_id"?: string | null
                  }
                  Update: {
                    "amount"?: number,"budget_item_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"debt_amount"?: number | null,"debt_id"?: string | null,"description"?: string | null,"expected_payment_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["tx_kind"],"occurred_on"?: string,"platform_id"?: string | null,"pocket_id"?: string,"transfer_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "transactions_budget_item_id_fkey"
      columns: ["budget_item_id"]
isOneToOne: false
      referencedRelation: "budget_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_debt_id_fkey"
      columns: ["debt_id"]
isOneToOne: false
      referencedRelation: "debt_balances"
      referencedColumns: ["debt_id"]
    },{
      foreignKeyName: "transactions_debt_id_fkey"
      columns: ["debt_id"]
isOneToOne: false
      referencedRelation: "debts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_expected_payment_id_fkey"
      columns: ["expected_payment_id"]
isOneToOne: false
      referencedRelation: "expected_payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_platform_id_fkey"
      columns: ["platform_id"]
isOneToOne: false
      referencedRelation: "platform_balances"
      referencedColumns: ["platform_id"]
    },{
      foreignKeyName: "transactions_platform_id_fkey"
      columns: ["platform_id"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_transfer_id_fkey"
      columns: ["transfer_id"]
isOneToOne: false
      referencedRelation: "transfers"
      referencedColumns: ["id"]
    }
                  ]
                },"transfers": {
                  Row: {
                    "created_at": string,"fee": number,"from_amount": number,"from_platform_id": string,"id": string,"note": string | null,"occurred_on": string,"pocket_id": string,"rate": number,"to_amount": number,"to_platform_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fee"?: number,"from_amount": number,"from_platform_id": string,"id"?: string,"note"?: string | null,"occurred_on"?: string,"pocket_id": string,"rate": number,"to_amount": number,"to_platform_id": string
                  }
                  Update: {
                    "created_at"?: string,"fee"?: number,"from_amount"?: number,"from_platform_id"?: string,"id"?: string,"note"?: string | null,"occurred_on"?: string,"pocket_id"?: string,"rate"?: number,"to_amount"?: number,"to_platform_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transfers_from_platform_id_fkey"
      columns: ["from_platform_id"]
isOneToOne: false
      referencedRelation: "platform_balances"
      referencedColumns: ["platform_id"]
    },{
      foreignKeyName: "transfers_from_platform_id_fkey"
      columns: ["from_platform_id"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transfers_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transfers_to_platform_id_fkey"
      columns: ["to_platform_id"]
isOneToOne: false
      referencedRelation: "platform_balances"
      referencedColumns: ["platform_id"]
    },{
      foreignKeyName: "transfers_to_platform_id_fkey"
      columns: ["to_platform_id"]
isOneToOne: false
      referencedRelation: "platforms"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "debt_balances": {
                  Row: {
                    "debt_id": string,"pocket_id": string,"remaining": number | null,"settled": number | null
                  }
                  ComputedFields: never
                  Insert: {
                           "debt_id"?: string | null,"pocket_id"?: string | null,"remaining"?: never,"settled"?: never
                         }
                        Update: {
                           "debt_id"?: string | null,"pocket_id"?: string | null,"remaining"?: never,"settled"?: never
                         }
                        Relationships: [
                    {
      foreignKeyName: "debts_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_balances": {
                  Row: {
                    "balance": number | null,"platform_id": string,"pocket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "balance"?: never,"platform_id"?: string | null,"pocket_id"?: string | null
                         }
                        Update: {
                           "balance"?: never,"platform_id"?: string | null,"pocket_id"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "platforms_pocket_id_fkey"
      columns: ["pocket_id"]
isOneToOne: false
      referencedRelation: "pockets"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "can_edit_pocket":
{ Args: { "p_pocket": string }; Returns: boolean
                           },
"create_transfer":
{ Args: { "p_fee": number,"p_from": string,"p_from_amount": number,"p_note": string,"p_occurred_on": string,"p_pocket": string,"p_to": string,"p_to_amount": number }; Returns: string
                           },
"fix_month_balances":
{ Args: { "p_counts": Json,"p_fixed_on": string,"p_month": string,"p_note"?: string,"p_pocket": string }; Returns: number
                           },
"is_pocket_member":
{ Args: { "p_pocket": string }; Returns: boolean
                           },
"is_pocket_owner":
{ Args: { "p_pocket": string }; Returns: boolean
                           },
"pocket_role_of":
{ Args: { "p_pocket": string }; Returns: Database["public"]['Enums']["pocket_role"]
                           },
"receive_expected_payment":
{ Args: { "p_amount": number,"p_id": string,"p_occurred_on": string }; Returns: string
                           },
"reconcile_platform":
{ Args: { "p_counted": number,"p_note": string,"p_occurred_on": string,"p_platform": string }; Returns: number
                           },
"share_pocket":
{ Args: { "p_email": string,"p_pocket": string,"p_role": Database["public"]['Enums']["pocket_role"] }; Returns: undefined
                           }
          }
          Enums: {
            "category_kind": "expense"|"income","debt_direction": "borrowed"|"lent","expected_status": "pending"|"received"|"cancelled","platform_kind": "bank"|"mobile_money"|"online"|"cash"|"other","platform_purpose": "spending"|"savings"|"investment","pocket_role": "owner"|"editor"|"viewer","repay_method": "flexible"|"fixed"|"percent"|"installments","tx_kind": "income"|"expense"|"transfer_out"|"transfer_in"|"transfer_fee"|"adjustment"|"debt_received"|"debt_given"|"debt_repaid"|"debt_collected"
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
            "category_kind": ["expense", "income"],"debt_direction": ["borrowed", "lent"],"expected_status": ["pending", "received", "cancelled"],"platform_kind": ["bank", "mobile_money", "online", "cash", "other"],"platform_purpose": ["spending", "savings", "investment"],"pocket_role": ["owner", "editor", "viewer"],"repay_method": ["flexible", "fixed", "percent", "installments"],"tx_kind": ["income", "expense", "transfer_out", "transfer_in", "transfer_fee", "adjustment", "debt_received", "debt_given", "debt_repaid", "debt_collected"]
          }
        }
} as const
