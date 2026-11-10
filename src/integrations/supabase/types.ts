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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      azure_sync_config: {
        Row: {
          id: boolean
          token: string
          updated_at: string
        }
        Insert: {
          id?: boolean
          token: string
          updated_at?: string
        }
        Update: {
          id?: boolean
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      empregados: {
        Row: {
          admissao: string | null
          bairro: string | null
          cargo: string | null
          categoria: string | null
          cbo: string | null
          celular: string | null
          cep: string | null
          cidade: string | null
          cod_emp: number
          cod_epr: number
          cpf: string | null
          data_demissao: string | null
          data_nascimento: string | null
          departamento: string | null
          email: string | null
          empresa: string | null
          endereco: string | null
          estado_civil: string | null
          funcao: string | null
          grau_instrucao: string | null
          id: string
          motivo_demissao: string | null
          nome: string
          numero: string | null
          pis: string | null
          raca_cor: string | null
          rg: string | null
          salario: number | null
          sexo: string | null
          sindicato: string | null
          situacao: string | null
          telefone: string | null
          tipo_empregado: string | null
          uf: string | null
          updated_at: string
        }
        Insert: {
          admissao?: string | null
          bairro?: string | null
          cargo?: string | null
          categoria?: string | null
          cbo?: string | null
          celular?: string | null
          cep?: string | null
          cidade?: string | null
          cod_emp: number
          cod_epr: number
          cpf?: string | null
          data_demissao?: string | null
          data_nascimento?: string | null
          departamento?: string | null
          email?: string | null
          empresa?: string | null
          endereco?: string | null
          estado_civil?: string | null
          funcao?: string | null
          grau_instrucao?: string | null
          id?: string
          motivo_demissao?: string | null
          nome: string
          numero?: string | null
          pis?: string | null
          raca_cor?: string | null
          rg?: string | null
          salario?: number | null
          sexo?: string | null
          sindicato?: string | null
          situacao?: string | null
          telefone?: string | null
          tipo_empregado?: string | null
          uf?: string | null
          updated_at?: string
        }
        Update: {
          admissao?: string | null
          bairro?: string | null
          cargo?: string | null
          categoria?: string | null
          cbo?: string | null
          celular?: string | null
          cep?: string | null
          cidade?: string | null
          cod_emp?: number
          cod_epr?: number
          cpf?: string | null
          data_demissao?: string | null
          data_nascimento?: string | null
          departamento?: string | null
          email?: string | null
          empresa?: string | null
          endereco?: string | null
          estado_civil?: string | null
          funcao?: string | null
          grau_instrucao?: string | null
          id?: string
          motivo_demissao?: string | null
          nome?: string
          numero?: string | null
          pis?: string | null
          raca_cor?: string | null
          rg?: string | null
          salario?: number | null
          sexo?: string | null
          sindicato?: string | null
          situacao?: string | null
          telefone?: string | null
          tipo_empregado?: string | null
          uf?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      importacoes: {
        Row: {
          arquivo: string
          competencia: string | null
          created_at: string
          id: string
          linhas: number
          mensagem: string | null
          status: string
          tipo: string
          user_id: string | null
        }
        Insert: {
          arquivo: string
          competencia?: string | null
          created_at?: string
          id?: string
          linhas?: number
          mensagem?: string | null
          status?: string
          tipo: string
          user_id?: string | null
        }
        Update: {
          arquivo?: string
          competencia?: string | null
          created_at?: string
          id?: string
          linhas?: number
          mensagem?: string | null
          status?: string
          tipo?: string
          user_id?: string | null
        }
        Relationships: []
      }
      movimentos: {
        Row: {
          cod_epr: number
          codigo_rubrica: number | null
          competencia: string
          created_at: string
          departamento: string | null
          empregado_id: string | null
          empresa: string | null
          familia: string
          id: string
          importacao_id: string | null
          nome_empregado: string
          rubrica: string
          tipo: string
          unidade: string | null
          valor_calculado: number
          valor_informado: number
        }
        Insert: {
          cod_epr: number
          codigo_rubrica?: number | null
          competencia: string
          created_at?: string
          departamento?: string | null
          empregado_id?: string | null
          empresa?: string | null
          familia?: string
          id?: string
          importacao_id?: string | null
          nome_empregado: string
          rubrica: string
          tipo: string
          unidade?: string | null
          valor_calculado?: number
          valor_informado?: number
        }
        Update: {
          cod_epr?: number
          codigo_rubrica?: number | null
          competencia?: string
          created_at?: string
          departamento?: string | null
          empregado_id?: string | null
          empresa?: string | null
          familia?: string
          id?: string
          importacao_id?: string | null
          nome_empregado?: string
          rubrica?: string
          tipo?: string
          unidade?: string | null
          valor_calculado?: number
          valor_informado?: number
        }
        Relationships: [
          {
            foreignKeyName: "movimentos_empregado_id_fkey"
            columns: ["empregado_id"]
            isOneToOne: false
            referencedRelation: "empregados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimentos_importacao_id_fkey"
            columns: ["importacao_id"]
            isOneToOne: false
            referencedRelation: "importacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          departamento: string | null
          email: string | null
          id: string
          nome: string | null
        }
        Insert: {
          created_at?: string
          departamento?: string | null
          email?: string | null
          id: string
          nome?: string | null
        }
        Update: {
          created_at?: string
          departamento?: string | null
          email?: string | null
          id?: string
          nome?: string | null
        }
        Relationships: []
      }
      programacao_ferias: {
        Row: {
          admissao: string | null
          avos: string | null
          cod_epr: number
          dias_afast: number | null
          dias_direito: number | null
          dias_faltas: number | null
          fim: string | null
          gozados: number | null
          id: string
          inicio: string | null
          limite: string | null
          nome: string
          restante: number | null
          vencidas: number | null
          vencimento: string | null
        }
        Insert: {
          admissao?: string | null
          avos?: string | null
          cod_epr: number
          dias_afast?: number | null
          dias_direito?: number | null
          dias_faltas?: number | null
          fim?: string | null
          gozados?: number | null
          id?: string
          inicio?: string | null
          limite?: string | null
          nome: string
          restante?: number | null
          vencidas?: number | null
          vencimento?: string | null
        }
        Update: {
          admissao?: string | null
          avos?: string | null
          cod_epr?: number
          dias_afast?: number | null
          dias_direito?: number | null
          dias_faltas?: number | null
          fim?: string | null
          gozados?: number | null
          id?: string
          inicio?: string | null
          limite?: string | null
          nome?: string
          restante?: number | null
          vencidas?: number | null
          vencimento?: string | null
        }
        Relationships: []
      }
      provisoes_13: {
        Row: {
          admissao: string | null
          avos: string | null
          cod_epr: number
          competencia: string
          decimo_salario: number | null
          devido: number | null
          do_mes: number | null
          fgts: number | null
          id: string
          inss: number | null
          nome: string
          pis: number | null
          valor: number | null
          vantagens: number | null
        }
        Insert: {
          admissao?: string | null
          avos?: string | null
          cod_epr: number
          competencia: string
          decimo_salario?: number | null
          devido?: number | null
          do_mes?: number | null
          fgts?: number | null
          id?: string
          inss?: number | null
          nome: string
          pis?: number | null
          valor?: number | null
          vantagens?: number | null
        }
        Update: {
          admissao?: string | null
          avos?: string | null
          cod_epr?: number
          competencia?: string
          decimo_salario?: number | null
          devido?: number | null
          do_mes?: number | null
          fgts?: number | null
          id?: string
          inss?: number | null
          nome?: string
          pis?: number | null
          valor?: number | null
          vantagens?: number | null
        }
        Relationships: []
      }
      provisoes_ferias: {
        Row: {
          cod_epr: number
          competencia: string
          devido: number | null
          dias_proporcionais: number | null
          dias_vencidos: number | null
          do_mes: number | null
          faltas: number | null
          ferias: number | null
          fgts: number | null
          id: string
          inss: number | null
          nome: string
          pis: number | null
          um_terco: number | null
          vantagens: number | null
          vencimento: string | null
        }
        Insert: {
          cod_epr: number
          competencia: string
          devido?: number | null
          dias_proporcionais?: number | null
          dias_vencidos?: number | null
          do_mes?: number | null
          faltas?: number | null
          ferias?: number | null
          fgts?: number | null
          id?: string
          inss?: number | null
          nome: string
          pis?: number | null
          um_terco?: number | null
          vantagens?: number | null
          vencimento?: string | null
        }
        Update: {
          cod_epr?: number
          competencia?: string
          devido?: number | null
          dias_proporcionais?: number | null
          dias_vencidos?: number | null
          do_mes?: number | null
          faltas?: number | null
          ferias?: number | null
          fgts?: number | null
          id?: string
          inss?: number | null
          nome?: string
          pis?: number | null
          um_terco?: number | null
          vantagens?: number | null
          vencimento?: string | null
        }
        Relationships: []
      }
      user_company_access: {
        Row: {
          all_companies: boolean
          company_codes: number[]
          updated_at: string
          user_id: string
        }
        Insert: {
          all_companies?: boolean
          company_codes?: number[]
          updated_at?: string
          user_id: string
        }
        Update: {
          all_companies?: boolean
          company_codes?: number[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_manage_data: { Args: never; Returns: boolean }
      can_view_company: { Args: { _code: number }; Returns: boolean }
      can_view_dept: { Args: { _dept: string }; Returns: boolean }
      can_view_payroll_movement: {
        Args: { _code: number; _employee: string; _name: string }
        Returns: boolean
      }
      can_view_payroll_person: {
        Args: { _code: number; _name: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_full_viewer: { Args: never; Returns: boolean }
      listar_empresas: {
        Args: never
        Returns: {
          code: number
          name: string
        }[]
      }
      my_departamento: { Args: never; Returns: string }
      revincular_movimentos: { Args: never; Returns: number }
      set_user_company_access: {
        Args: {
          _all_companies: boolean
          _company_codes: number[]
          _user_id: string
        }
        Returns: undefined
      }
      zerar_base_importada: { Args: never; Returns: undefined }
    }
    Enums: {
      app_role: "diretoria" | "gestor" | "rh" | "financeiro" | "admin"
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
      app_role: ["diretoria", "gestor", "rh", "financeiro", "admin"],
    },
  },
} as const
