/// <reference types="vite/client" />
interface ImportMetaEnv { readonly VITE_RITFER_MODO?: string; readonly VITE_RITFER_RELAY?: string; readonly VITE_RITFER_LEMBRETE?: string }
interface ImportMeta { readonly env: ImportMetaEnv }
