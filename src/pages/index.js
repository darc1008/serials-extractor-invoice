import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import { Upload, Filter, Copy, Check, FileText, Hash } from 'lucide-react';
import { toast } from 'sonner';

export default function ExtractSerials() {
  const [serials, setSerials] = useState([]);
  const [startRange, setStartRange] = useState('');
  const [endRange, setEndRange] = useState('');
  const [filteredSerials, setFilteredSerials] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pdfjs, setPdfjs] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  // Cargar pdfjs-dist desde CDN para evitar problemas de compatibilidad con Webpack/Next.js
  useEffect(() => {
    const loadPdfJs = async () => {
      try {
        // Si ya está cargado, no hacer nada
        if (window.pdfjsLib) {
          setPdfjs(window.pdfjsLib);
          return;
        }

        // Crear el script para cargar PDF.js
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
        script.async = true;
        script.onload = () => {
          const pdfjsLib = window['pdfjs-dist/build/pdf'];
          if (pdfjsLib) {
            pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
            setPdfjs(pdfjsLib);
          }
        };
        document.head.appendChild(script);
      } catch (error) {
        console.error('Error loading pdfjs:', error);
        toast.error('Error al cargar el motor de PDF');
      }
    };
    loadPdfJs();
  }, []);

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!pdfjs) {
      toast.error('El motor de PDF aún se está cargando. Por favor, espera un momento.');
      return;
    }

    setLoading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const typedarray = new Uint8Array(event.target.result);
      try {
        const loadingTask = pdfjs.getDocument(typedarray);
        const pdf = await loadingTask.promise;
        let allSerials = [];

        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          
          // Unir todo el texto de la página eliminando espacios extras
          // A veces los seriales vienen divididos en varios elementos de texto
          const pageText = textContent.items.map(item => item.str).join(' ');
          const pageTextNoSpaces = textContent.items.map(item => item.str).join('');
          
          // Buscar en ambas versiones (con y sin espacios) para mayor precisión
          const found1 = pageText.match(/\b\d{18,20}\b/g) || [];
          const found2 = pageTextNoSpaces.match(/\d{18,20}/g) || [];
          
          allSerials = [...allSerials, ...found1, ...found2];
        }

        // Limpiar duplicados, filtrar solo los que parecen ICCIDs reales (empiezan con 89...)
        // y ordenar numéricamente
        const uniqueSerials = [...new Set(allSerials)]
          .filter(s => s.startsWith('89')) // Los ICCIDs suelen empezar con 89
          .sort((a, b) => a.localeCompare(b));

        setSerials(uniqueSerials);
        setFilteredSerials(uniqueSerials);
        toast.success(`Se encontraron ${uniqueSerials.length} seriales únicos.`);
      } catch (error) {
        console.error('Error al procesar el PDF:', error);
        toast.error('Error al leer el archivo PDF. Asegúrate de que sea un documento válido.');
      } finally {
        setLoading(false);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (pdfjs && !loading) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type === 'application/pdf') {
        handleFileUpload({ target: { files: [file] } });
      } else {
        toast.error('Por favor, sube un archivo PDF válido.');
      }
    }
  };

  const handleFilter = () => {
    if (!startRange && !endRange) {
      setFilteredSerials(serials);
      return;
    }

    // Validar que si hay texto, sean exactamente 20 dígitos
    if ((startRange && startRange.length !== 20) || (endRange && endRange.length !== 20)) {
      toast.error('Por favor, ingresa el serial completo de 20 dígitos');
      return;
    }

    const filtered = serials.filter(serial => {
      if (startRange && endRange) {
        // Determinamos cuál es el límite inferior y cuál el superior automáticamente
        // usando comparación de strings (alfanumérica/numérica)
        const isStartSmaller = startRange.localeCompare(endRange) <= 0;
        
        const minLimit = isStartSmaller ? startRange : endRange;
        const maxLimit = isStartSmaller ? endRange : startRange;
        
        return serial >= minLimit && serial <= maxLimit;
      }

      if (startRange) {
        return serial >= startRange;
      }
      
      if (endRange) {
        return serial <= endRange;
      }
      
      return true;
    });

    setFilteredSerials(filtered);
    toast.info(`Filtrado: ${filtered.length} seriales en el rango.`);
  };

  const handleResetFilters = () => {
    setStartRange('');
    setEndRange('');
    setFilteredSerials(serials);
    toast.info('Filtros restablecidos');
  };

  const handleClear = () => {
    setSerials([]);
    setFilteredSerials([]);
    setStartRange('');
    setEndRange('');
    toast.info('Datos limpiados');
  };

  const copyToClipboard = () => {
    const text = filteredSerials.join('\n');
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      toast.success('Seriales copiados al portapapeles');
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4 sm:px-6 font-sans">
      <Head>
        <title>Extractor de Seriales </title>
      </Head>

      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <header className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-600 rounded-2xl shadow-lg shadow-blue-200 mb-4">
            <FileText className="text-white" size={32} />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
            Extractor de Seriales
          </h1>
          <p className="mt-2 text-slate-500">
            Sube tu factura PDF para obtener los ICCIDs automáticamente.
          </p>
        </header>

        <main className="space-y-6">
          {/* Step 1: Upload */}
          <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center gap-3 mb-4">
              <span className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-xs font-bold">1</span>
              <h2 className="font-semibold text-slate-800">Cargar archivo PDF</h2>
            </div>

            <div 
              className="relative"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <label className={`flex flex-col items-center justify-center w-full h-40 border-2 border-dashed rounded-xl cursor-pointer transition-all ${
                isDragging 
                  ? 'border-blue-500 bg-blue-50' 
                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300'
              } ${!pdfjs ? 'opacity-50 cursor-not-allowed' : ''}`}>
                <div className="flex flex-col items-center justify-center text-center px-4">
                  <Upload className={`w-8 h-8 mb-3 ${isDragging ? 'text-blue-500' : 'text-slate-400'}`} />
                  <p className="text-sm font-medium text-slate-700">
                    {isDragging ? '¡Suelta el archivo!' : pdfjs ? 'Haz clic o arrastra el PDF' : 'Cargando motor...'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Solo archivos .pdf</p>
                </div>
                <input 
                  type="file" 
                  className="hidden" 
                  accept=".pdf" 
                  onChange={handleFileUpload}
                  disabled={loading || !pdfjs}
                />
              </label>
            </div>

            {loading && (
              <div className="mt-4 flex items-center justify-center gap-2 text-blue-600 font-medium text-sm animate-pulse">
                <Hash className="animate-spin" size={16} />
                Extrayendo datos...
              </div>
            )}
          </section>

          {/* Step 2: Filters (Only if serials exist) */}
          {serials.length > 0 && (
            <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex items-center gap-3 mb-4">
                <span className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-xs font-bold">2</span>
                <h2 className="font-semibold text-slate-800">Filtrar por rango (opcional)</h2>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-500 ml-1">Desde (20 dígitos exactos)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={20}
                    placeholder="89520000000000000000"
                    value={startRange}
                    onChange={(e) => setStartRange(e.target.value.replace(/\D/g, ''))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-500 ml-1">Hasta (20 dígitos exactos)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={20}
                    placeholder="89520000000000000000"
                    value={endRange}
                    onChange={(e) => setEndRange(e.target.value.replace(/\D/g, ''))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
              </div>
              
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleFilter}
                  className="flex-1 min-w-[140px] flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors shadow-sm"
                >
                  <Filter size={16} />
                  Aplicar Filtro
                </button>
                <button
                  onClick={handleResetFilters}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium rounded-lg transition-colors"
                >
                  Limpiar Filtros
                </button>
                <button
                  onClick={handleClear}
                  className="px-4 py-2.5 text-red-500 hover:bg-red-50 font-medium rounded-lg transition-colors"
                >
                  Borrar Todo
                </button>
              </div>
            </section>
          )}

          {/* Results */}
          {serials.length > 0 && (
            <section className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-700">
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div>
                  <h2 className="font-bold text-slate-800">Resultados</h2>
                  <p className="text-xs text-slate-500">
                    {filteredSerials.length} de {serials.length} encontrados
                  </p>
                </div>
                <button
                  onClick={copyToClipboard}
                  disabled={filteredSerials.length === 0}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm transition-all ${
                    copied 
                      ? 'bg-green-100 text-green-700' 
                      : 'bg-slate-900 text-white hover:bg-slate-800 shadow-md'
                  } disabled:opacity-30`}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? '¡Copiado!' : 'Copiar Lista'}
                </button>
              </div>
              
              <div className="p-4">
                <div className="bg-slate-50 rounded-xl border border-slate-100 max-h-80 overflow-y-auto custom-scrollbar">
                  {filteredSerials.length > 0 ? (
                    <div className="divide-y divide-slate-200/50">
                      {filteredSerials.map((serial, index) => (
                        <div key={index} className="flex items-center px-4 py-2.5 hover:bg-white transition-colors">
                          <span className="w-8 text-slate-400 font-mono text-[10px] select-none">{index + 1}</span>
                          <span className="text-slate-700 font-mono text-sm tracking-tight">
                            {serial}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-12 text-center">
                      <p className="text-slate-400 text-sm italic">No hay resultados con estos filtros.</p>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </main>

       
      </div>

      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #e2e8f0;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #cbd5e1;
        }
      `}</style>
    </div>
  );
}
