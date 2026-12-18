import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDebounce } from "../hooks/useDebounce";

interface SearchBarProps {
  onSearch: (query: string) => void;
  placeholder?: string;
  initialValue?: string;
}

export function SearchBar({ onSearch, placeholder = "Buscar músicas, álbuns ou artistas...", initialValue = "" }: SearchBarProps) {
  const [value, setValue] = useState(initialValue);
  const debouncedValue = useDebounce(value, 700);
  // Evita disparar a busca ao montar (a caixa pode ser recriada ao trocar de tela)
  const lastSent = useRef(initialValue);

  useEffect(() => {
    if (debouncedValue === lastSent.current) return;
    lastSent.current = debouncedValue;
    onSearch(debouncedValue);
  }, [debouncedValue, onSearch]);

  return (
    <div className="relative w-full max-w-2xl group">
      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
        <Search className="h-5 w-5 text-zinc-500 group-focus-within:text-[#00AAFF] transition-colors" />
      </div>
      <input
        id="search-input"
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            // Busca na hora e fecha o teclado no celular
            lastSent.current = value;
            onSearch(value);
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="block w-full pl-12 pr-11 py-3.5 bg-zinc-900 border border-zinc-800 rounded-full text-base text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#00AAFF]/30 focus:border-[#00AAFF]/60 transition-all shadow-[0_5px_15px_rgba(0,0,0,0.5)] [&::-webkit-search-cancel-button]:hidden"
        placeholder={placeholder}
      />
      {value && (
        <button
          onClick={() => { setValue(""); document.getElementById("search-input")?.focus(); }}
          className="absolute inset-y-0 right-0 pr-4 flex items-center text-zinc-500 hover:text-white transition-colors"
          aria-label="Limpar busca"
        >
          <X className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
