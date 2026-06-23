"use client";

import { FileSpreadsheet, Loader2, UploadCloud } from "lucide-react";
import { ChangeEvent, DragEvent, useRef, useState } from "react";
import { formatBytes, readSpreadsheet } from "@/lib/rule-engine";
import { Dataset } from "@/lib/types";

interface UploadDropzoneProps {
  label?: string;
  compact?: boolean;
  onDatasetReady: (dataset: Dataset) => void;
  onError?: (message: string) => void;
}

export function UploadDropzone({
  label = "Envie um arquivo .csv ou .xlsx para iniciar a análise",
  compact = false,
  onDatasetReady,
  onError
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("Aguardando arquivo");

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFile(selected);
    setProgress(0);
    setStatus(selected ? "Arquivo selecionado" : "Aguardando arquivo");
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const selected = event.dataTransfer.files?.[0] ?? null;
    setFile(selected);
    setProgress(0);
    setStatus(selected ? "Arquivo selecionado" : "Aguardando arquivo");
  }

  async function processFile() {
    if (!file || processing) return;
    try {
      setProcessing(true);
      setStatus("Validando formato");
      setProgress(20);
      const dataset = await readSpreadsheet(file);
      setStatus("Gerando prévia e perfil");
      setProgress(75);
      onDatasetReady(dataset);
      setProgress(100);
      setStatus("Processamento concluído");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível processar o arquivo.";
      setStatus("Erro no processamento");
      setProgress(0);
      onError?.(message);
    } finally {
      setProcessing(false);
    }
  }

  return (
    <section className={`panel ${compact ? "p-4" : "p-5"}`}>
      <div
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
        className="flex min-h-44 flex-col items-center justify-center rounded-lg border border-dashed border-app-border bg-app-surface p-5 text-center transition hover:border-app-accent"
      >
        <span className="grid h-12 w-12 place-items-center rounded-full border border-app-border text-app-accent">
          <UploadCloud aria-hidden="true" size={24} />
        </span>
        <h3 className="mt-4 text-base font-semibold text-app-text">{label}</h3>
        <p className="mt-2 text-sm text-app-muted">Limite de 10 MB, até 50.000 linhas e 100 colunas no MVP.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <input ref={inputRef} type="file" accept=".csv,.xlsx" className="hidden" onChange={chooseFile} />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-md border border-app-border px-4 py-2 text-sm text-app-text transition hover:border-app-accent hover:text-app-accent"
          >
            <FileSpreadsheet aria-hidden="true" size={16} />
            Escolher arquivo
          </button>
          <button
            type="button"
            onClick={processFile}
            disabled={!file || processing}
            className="inline-flex items-center gap-2 rounded-md bg-app-accent px-4 py-2 text-sm font-semibold text-black transition hover:bg-app-accentHover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {processing ? <Loader2 aria-hidden="true" size={16} className="animate-spin" /> : null}
            Processar dados
          </button>
        </div>
      </div>
      <div className="mt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-app-muted">{status}</span>
          <span className="text-app-text">{file ? `${file.name} · ${formatBytes(file.size)}` : "Nenhum arquivo"}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-app-surface">
          <div className="h-full rounded-full bg-app-accent transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </section>
  );
}
