import React, { useState, useEffect, useRef } from 'react';
import { Mail, FileText, Printer, Save, Download, Wifi, WifiOff, MessageCircle, Share2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import emailjs from '@emailjs/browser';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { cn } from './lib/utils';
import { CHECKLIST_ITEMS, IMPLEMENTO_ITEMS, PLACAS, EMAILJS_CONFIG } from './constants';
import { SignatureModal } from './components/SignatureModal';

interface FormState {
  motorista: string;
  data: string;
  km: string;
  placa: string;
  combustivel: number;
  checklist: Record<string, 'ok' | 'nc' | null>;
  checklistObs: Record<string, string>;
  implemento: Record<string, 'ok' | 'nc' | null>;
  implementoObs: Record<string, string>;
  observacoes: string;
  emailDestino: string;
  assinaturaMotorista: string | null;
  assinaturaResponsavel: string | null;
}

const INITIAL_STATE: FormState = {
  motorista: '',
  data: new Date().toISOString().split('T')[0],
  km: '',
  placa: '',
  combustivel: 0,
  checklist: {},
  checklistObs: {},
  implemento: {},
  implementoObs: {},
  observacoes: '',
  emailDestino: '',
  assinaturaMotorista: null,
  assinaturaResponsavel: null,
};

export default function App() {
  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isPdfMode, setIsPdfMode] = useState(false);
  const [logoBase64, setLogoBase64] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [modalType, setModalType] = useState<'motorista' | 'responsavel' | null>(null);
  const fichaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    if (EMAILJS_CONFIG.publicKey) {
      emailjs.init(EMAILJS_CONFIG.publicKey);
    }

    // Pre-load logo as Base64 to avoid html2canvas CORS/loading issues
    const loadLogo = async () => {
      try {
        const response = await fetch('/logo.png');
        const blob = await response.blob();
        const reader = new FileReader();
        reader.onloadend = () => {
          setLogoBase64(reader.result as string);
        };
        reader.readAsDataURL(blob);
      } catch (err) {
        console.error('Erro ao carregar logo:', err);
        // Fallback para um placeholder se falhar
        setLogoBase64('https://picsum.photos/seed/vertical/200/100');
      }
    };
    loadLogo();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const handleBeforePrint = () => setIsPdfMode(true);
    const handleAfterPrint = () => setIsPdfMode(false);
    
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  const imprimirDocumento = async () => {
    setIsPdfMode(true);
    // Pequeno delay para garantir que o React renderizou o modo compacto do PDF
    await new Promise(resolve => setTimeout(resolve, 300));
    window.print();
    setIsPdfMode(false);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target;
    setForm(prev => ({ ...prev, [id]: value }));
  };

  const handleCheck = (item: string, type: 'ok' | 'nc', isImpl = false) => {
    const key = isImpl ? 'implemento' : 'checklist';
    setForm(prev => ({
      ...prev,
      [key]: { ...prev[key as keyof FormState] as object, [item]: type }
    }));
  };

  const handleObsChange = (item: string, value: string, isImpl = false) => {
    const key = isImpl ? 'implementoObs' : 'checklistObs';
    setForm(prev => ({
      ...prev,
      [key]: { ...prev[key as keyof FormState] as object, [item]: value }
    }));
  };

  const handleCombustivel = (level: number) => {
    setForm(prev => ({ ...prev, combustivel: level }));
  };

  const getSummaryMessage = () => {
    const ncs = Object.entries(form.checklist)
      .filter(([_, status]) => status === 'nc')
      .map(([item]) => `- ${item}${form.checklistObs[item] ? `: ${form.checklistObs[item]}` : ''}`);
    
    const implNcs = Object.entries(form.implemento)
      .filter(([_, status]) => status === 'nc')
      .map(([item]) => `- ${item}${form.implementoObs[item] ? `: ${form.implementoObs[item]}` : ''}`);

    let message = `*Checklist de Veículo - Vertical Locações*\n\n`;
    message += `*Motorista:* ${form.motorista || 'Não informado'}\n`;
    message += `*Data:* ${form.data}\n`;
    message += `*Placa:* ${form.placa || 'Não informada'}\n`;
    message += `*KM:* ${form.km || '0'}\n`;
    message += `*Combustível:* ${form.combustivel}/8\n\n`;

    if (ncs.length > 0 || implNcs.length > 0) {
      message += `*ITENS COM NÃO CONFORMIDADE (NC):*\n`;
      if (ncs.length > 0) message += `_Veículo:_\n${ncs.join('\n')}\n`;
      if (implNcs.length > 0) message += `_Implemento:_\n${implNcs.join('\n')}\n`;
    } else {
      message += `*Todos os itens em conformidade (OK).*`;
    }

    if (form.observacoes) {
      message += `\n\n*Observações:* ${form.observacoes}`;
    }
    return message;
  };

  const compartilharWhatsApp = () => {
    const message = getSummaryMessage();
    const encodedMessage = encodeURIComponent(message);
    window.open(`https://wa.me/?text=${encodedMessage}`, '_blank');
  };

  const generatePdfInstance = async () => {
    if (!fichaRef.current) return null;
    
    // Ativa o modo PDF para aplicar estilos de otimização
    setIsPdfMode(true);
    
    // Pequeno delay para garantir que o React renderizou com a nova classe
    await new Promise(resolve => setTimeout(resolve, 500));

    try {
      const element = fichaRef.current;
      
      // Captura o elemento como uma imagem (screenshot)
      const canvas = await html2canvas(element, {
        scale: 2, // Boa qualidade sem ser pesado demais
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 790 // Match the width in index.css (790px)
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      
      // Cria o PDF no formato A4
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const imgProps = pdf.getImageProperties(imgData);
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
      
      // Se a imagem for maior que uma página A4, vamos dividir em duas
      const pageHeight = pdf.internal.pageSize.getHeight();
      let heightLeft = pdfHeight;
      let position = 0;

      // Adiciona a primeira página
      pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, pdfHeight);
      heightLeft -= pageHeight;

      // Se sobrar conteúdo, adiciona uma segunda página
      while (heightLeft > 0) {
        position = heightLeft - pdfHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, pdfHeight);
        heightLeft -= pageHeight;
      }

      return pdf;
    } catch (error) {
      console.error('Erro ao gerar instância do PDF:', error);
      return null;
    } finally {
      setIsPdfMode(false);
    }
  };

  const compartilharArquivo = async () => {
    if (!fichaRef.current) return;
    
    const summary = getSummaryMessage();

    try {
      showToast('Gerando PDF para compartilhar...');
      
      const pdf = await generatePdfInstance();
      if (!pdf) throw new Error('Falha ao gerar PDF');

      const filename = `checklist_${form.placa || 'veiculo'}_${form.data}.pdf`;
      const pdfBlob = pdf.output('blob');
      const file = new File([pdfBlob], filename, { type: 'application/pdf' });

      // Verifica se o navegador suporta a API de compartilhamento
      if (navigator.share) {
        try {
          // Tenta compartilhar o arquivo e o texto juntos (alguns navegadores permitem)
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            try {
              await navigator.share({
                files: [file],
                title: 'Checklist de Veículo',
              });
              showToast('Arquivo enviado com sucesso!');
            } catch (shareErr: any) {
              // Se falhar ao enviar só o arquivo, tenta com texto (fallback)
              if (shareErr.name !== 'AbortError') {
                await navigator.share({
                  title: 'Checklist de Veículo',
                  text: summary
                });
                showToast('O sistema enviou apenas o texto. Anexe o PDF manualmente.');
              }
            }
          } else {
            // Se não puder compartilhar arquivo, tenta compartilhar o texto
            await navigator.share({
              title: 'Checklist de Veículo',
              text: summary
            });
            showToast('O sistema não permitiu enviar o arquivo. O texto foi compartilhado.');
          }
        } catch (shareError: any) {
          if (shareError.name !== 'AbortError') {
            console.error('Erro no navigator.share:', shareError);
            // Fallback final para WhatsApp Web/App (apenas texto)
            compartilharWhatsApp();
          }
        }
      } else {
        // Se navigator.share não existe (comum em WebViews de APKs simples)
        // A melhor alternativa é baixar o PDF e depois abrir o WhatsApp com o texto
        await gerarPDF(true); // Isso vai disparar o download
        showToast('PDF baixado! Agora você pode anexá-lo no WhatsApp.');
        setTimeout(() => compartilharWhatsApp(), 2000);
      }
    } catch (error: any) {
      console.error('Erro geral no compartilhamento:', error);
      showToast('Erro ao processar o arquivo. Tente usar o botão PDF.');
    }
  };

  const salvarDados = () => {
    localStorage.setItem('checklist_offline', JSON.stringify(form));
    showToast('Salvo localmente!');
  };

  const carregarDados = () => {
    const saved = localStorage.getItem('checklist_offline');
    if (saved) {
      setForm(JSON.parse(saved));
      showToast('Dados carregados!');
    } else {
      showToast('Nenhum dado salvo encontrado.');
    }
  };

  const gerarPDF = async (shouldSave = true) => {
    showToast('Gerando PDF (Captura de Tela)...');
    
    try {
      const pdf = await generatePdfInstance();
      if (!pdf) throw new Error('Falha ao gerar PDF');

      if (shouldSave) {
        pdf.save(`checklist_${form.placa || 'veiculo'}_${form.data}.pdf`);
        return null;
      } else {
        return pdf.output('datauristring');
      }
    } catch (error) {
      console.error('Erro ao gerar PDF:', error);
      showToast('Erro ao gerar PDF. Tente novamente.');
      return null;
    }
  };

  const enviarEmail = async () => {
    if (!isOnline) return showToast('Você está offline. Conecte-se para enviar.');
    if (!form.emailDestino) return showToast('Digite o email de destino.');

    try {
      const pdfBase64 = await gerarPDF(false);
      if (!pdfBase64) return;

      await emailjs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateId, {
        to_email: form.emailDestino,
        placa: form.placa || 'Veículo',
        motorista: form.motorista,
        message: `Checklist realizado em ${form.data}.`,
        attachment: pdfBase64
      });
      showToast('Email enviado com sucesso!');
    } catch (error) {
      console.error(error);
      showToast('Erro no envio. Verifique o console.');
    }
  };

  const handleSignature = (dataUrl: string) => {
    if (modalType === 'motorista') {
      setForm(prev => ({ ...prev, assinaturaMotorista: dataUrl }));
    } else if (modalType === 'responsavel') {
      setForm(prev => ({ ...prev, assinaturaResponsavel: dataUrl }));
    }
  };

  return (
    <div className="min-h-screen bg-[#2a2a2a] p-4 font-mono text-[11px] leading-relaxed">
      <div className="max-w-[900px] mx-auto">
        
        {/* Connection Status */}
        <div className={cn(
          "text-center p-2 mb-3 rounded font-bold uppercase tracking-wider border print:hidden",
          isOnline ? "bg-[#e8f5e9] text-[#2e7d32] border-[#2e7d32]" : "bg-[#ffebee] text-[#c62828] border-[#c62828]"
        )}>
          {isOnline ? (
            <span className="flex items-center justify-center gap-2"><Wifi size={14} /> Online - Pronto para envio</span>
          ) : (
            <span className="flex items-center justify-center gap-2"><WifiOff size={14} /> Offline - Salvamento Local Ativo</span>
          )}
        </div>

        {/* Share Section */}
        <div className="bg-white p-4 rounded border-2 border-black mb-4 flex justify-center print:hidden">
          <button
            onClick={compartilharArquivo}
            title="Compartilhar checklist (WhatsApp, PDF, etc)"
            className="w-full sm:w-auto bg-[#25D366] text-white px-8 py-3 rounded-lg font-bold flex items-center justify-center gap-3 hover:bg-[#128C7E] transition-all transform hover:scale-105 shadow-md"
          >
            <Share2 size={20} /> 
            <span className="text-lg">Compartilhar Checklist</span>
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2 mb-4 print:hidden">
          <button onClick={() => gerarPDF(true)} className="flex-1 sm:flex-none bg-[#d4a017] text-black px-4 py-3 rounded font-bold flex items-center justify-center gap-2 hover:bg-[#b88a14] transition-colors">
            <Download size={14} /> PDF
          </button>
          <button onClick={imprimirDocumento} className="flex-1 sm:flex-none bg-white text-black border-2 border-black px-4 py-3 rounded font-bold flex items-center justify-center gap-2 hover:bg-gray-100 transition-colors">
            <Printer size={14} /> Imprimir
          </button>
          <button onClick={salvarDados} className="flex-1 sm:flex-none bg-[#2e7d32] text-white px-4 py-3 rounded font-bold flex items-center justify-center gap-2 hover:bg-[#1b5e20] transition-colors">
            <Save size={14} /> Salvar
          </button>
          <button onClick={carregarDados} className="flex-1 sm:flex-none bg-[#1565c0] text-white px-4 py-3 rounded font-bold flex items-center justify-center gap-2 hover:bg-[#0d47a1] transition-colors">
            <FileText size={14} /> Carregar
          </button>
        </div>

        {/* Ficha A4 */}
        <div 
          ref={fichaRef} 
          className={cn(
            "bg-white w-full p-3 sm:p-8 shadow-2xl print:shadow-none print:p-0 print:m-0 notranslate font-bold a4-preview",
            !isPdfMode && "mx-auto",
            isPdfMode && "pdf-container pdf-compact shadow-none"
          )} 
          translate="no"
        >
          
          {/* Header */}
          <div className={cn("border-2 border-black mb-1", isPdfMode && "mb-0.5 pdf-header")}>
            <div className="grid grid-cols-[1fr_3fr]">
              {/* Logo Column */}
              <div className={cn("flex items-center justify-center p-2 border-r border-black", isPdfMode && "p-1")}>
                {logoBase64 ? (
                  <img src={logoBase64} alt="Vertical Locações" className={cn("max-h-24 w-auto object-contain", isPdfMode && "max-h-16")} referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-32 h-16 bg-gray-100 flex items-center justify-center text-[10px] text-gray-400">Carregando Logo...</div>
                )}
              </div>

              {/* Info Column */}
              <div className="flex flex-col">
                {/* Title Row */}
                <div className={cn("flex flex-col items-center justify-center text-center p-2 border-b border-black bg-[#e8e8e8]", isPdfMode && "p-1")}>
                  <h1 className={cn("font-bold text-[16px] uppercase", isPdfMode && "text-[14px]")}>Check-List de Veículos</h1>
                  <span className={cn("text-[13px]", isPdfMode && "text-[12px]")}>Veículos Semi-Pesado</span>
                </div>
                
                {/* Meta Row */}
                <div className="grid grid-cols-3 h-full">
                  <div className={cn("p-1 border-r border-black flex items-center justify-center text-[11px] font-bold", isPdfMode && "p-0.5 text-[10px]")}>
                    COD: FORM-01
                  </div>
                  <div className={cn("p-1 border-r border-black flex items-center justify-center text-[11px] font-bold", isPdfMode && "p-0.5 text-[10px]")}>
                    Elaboração: 18/12/24
                  </div>
                  <div className={cn("p-1 flex items-center justify-center text-[11px] font-bold", isPdfMode && "p-0.5 text-[10px]")}>
                    Revisão: 00
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Dados do Veículo */}
          <div className={cn("border-2 border-black border-t-0 mb-1", isPdfMode && "mb-0.5")}>
            {/* Row 1: Motorista and Data */}
            <div className="grid grid-cols-[2fr_1fr] border-b border-black">
              <div className={cn("p-1 border-r border-black flex items-center gap-2", isPdfMode && "p-0.5")}>
                <span className={cn("font-bold text-[11px] uppercase whitespace-nowrap", isPdfMode && "text-[10px]")}>MOTORISTA:</span>
                {isPdfMode ? (
                  <span className="text-[12px] font-bold text-black">{form.motorista}</span>
                ) : (
                  <div className="relative w-full flex items-center">
                    <span className="hidden print:inline text-[12px] font-bold text-black">{form.motorista}</span>
                    <input 
                      type="text" 
                      id="motorista" 
                      value={form.motorista} 
                      onChange={handleInputChange} 
                      className="w-full outline-none bg-transparent text-[12px] font-bold border-b border-transparent focus:border-gray-300 print:hidden text-black" 
                    />
                  </div>
                )}
              </div>
              <div className={cn("p-1 flex items-center gap-2", isPdfMode && "p-0.5")}>
                <span className={cn("font-bold text-[11px] uppercase whitespace-nowrap", isPdfMode && "text-[10px]")}>DATA:</span>
                {isPdfMode ? (
                  <span className="text-[12px] font-bold text-black">{form.data ? new Date(form.data + 'T00:00:00').toLocaleDateString('pt-BR') : ''}</span>
                ) : (
                  <div className="relative w-full flex items-center">
                    <span className="hidden print:inline text-[12px] font-bold text-black">{form.data ? new Date(form.data + 'T00:00:00').toLocaleDateString('pt-BR') : ''}</span>
                    <input 
                      type="date" 
                      id="data" 
                      value={form.data} 
                      onChange={handleInputChange} 
                      className="w-full outline-none bg-transparent text-[12px] font-bold print:hidden text-black" 
                    />
                  </div>
                )}
              </div>

            </div>

            {/* Row 2: KM, Placa, Combustível */}
            <div className="grid grid-cols-[1fr_1fr_1fr]">
              <div className={cn("p-1 border-r border-black flex items-center gap-2", isPdfMode && "p-0.5")}>
                <span className={cn("font-bold text-[11px] uppercase whitespace-nowrap", isPdfMode && "text-[10px]")}>KM:</span>
                {isPdfMode ? (
                  <span className="text-[12px] font-bold text-black">{form.km}</span>
                ) : (
                  <div className="relative w-full flex items-center">
                    <span className="hidden print:inline text-[12px] font-bold text-black">{form.km}</span>
                    <input 
                      type="number" 
                      id="km" 
                      value={form.km} 
                      onChange={handleInputChange} 
                      className="w-full outline-none bg-transparent text-[12px] font-bold print:hidden text-black" 
                    />
                  </div>
                )}
              </div>
              <div className={cn("p-1 border-r border-[#000000] flex items-center gap-2", isPdfMode && "p-0.5")}>
                <span className={cn("font-bold text-[11px] uppercase whitespace-nowrap", isPdfMode && "text-[10px]")}>PLACA:</span>
                {isPdfMode ? (
                  <span className="text-[12px] font-bold text-black">{form.placa}</span>
                ) : (
                  <div className="relative w-full flex items-center">
                    <span className="hidden print:inline text-[12px] font-bold text-black">{form.placa}</span>
                    <select 
                      id="placa" 
                      value={form.placa} 
                      onChange={handleInputChange} 
                      className="w-full outline-none bg-transparent text-[12px] appearance-none cursor-pointer font-bold print:hidden text-black"
                    >
                      <option value="">Selecione...</option>
                      {PLACAS.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                )}
              </div>

              <div className={cn("p-1 flex flex-col justify-center", isPdfMode && "p-0.5")}>
                <span className={cn("font-bold text-[9px] uppercase text-center mb-0.5", isPdfMode && "text-[8px]")}>Combustível:</span>
                <div className="flex justify-center gap-0.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map(level => (
                    <div
                      key={level}
                      onClick={() => handleCombustivel(level)}
                      className={cn(
                        "w-3 h-4 border border-black cursor-pointer transition-colors",
                        isPdfMode && "w-3 h-4",
                        form.combustivel >= level ? "bg-[#2e7d32]" : "bg-white"
                      )}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>


          {/* Checklist */}
          <div className={cn("border-2 border-black border-t-0 mb-1", isPdfMode && "mb-0.5")}>
            <table className="w-full border-collapse text-[12px] table-fixed">
              <thead>
                <tr className={cn("bg-gray-100", isPdfMode && "bg-gray-50")}>
                  <th className={cn("border border-black p-1 text-left pl-1 w-[35%] uppercase font-bold text-[10px]", isPdfMode && "p-0.5")}>ITEM</th>
                  <th className={cn("border border-black p-1 uppercase font-bold text-[10px] w-[8%]", isPdfMode && "p-0.5")}>OK</th>
                  <th className={cn("border border-black p-1 uppercase font-bold text-[10px] w-[8%]", isPdfMode && "p-0.5")}>N.C.</th>
                  <th className={cn("border border-black p-1 uppercase font-bold text-[10px] w-[49%]", isPdfMode && "p-0.5")}>OBS</th>
                </tr>
              </thead>
              <tbody>
                {CHECKLIST_ITEMS.map((item, idx) => (
                  <tr key={item} className={cn("min-h-[20px]", idx % 2 === 1 ? "bg-[#fafafa]" : "bg-white", form.checklist[item] === 'nc' && "bg-[#fff3cd]")}>
                    <td className={cn("border border-black p-1 pl-1 font-bold text-[11px] w-[35%] overflow-hidden break-words", isPdfMode && "p-[3px] pl-1 text-[9.5px]")}>{item}</td>
                    <td className={cn("border border-black p-1 text-center w-[8%]", isPdfMode ? "p-[1px]" : "p-0.5")}>
                      <div className="flex justify-center">
                        <div
                          onClick={() => handleCheck(item, 'ok')}
                          className={cn(
                            "border border-black rounded-full cursor-pointer transition-all flex items-center justify-center bg-white",
                            isPdfMode ? "w-3 h-3" : "w-5 h-5",
                            form.checklist[item] === 'ok' && "bg-[#e8f5e9] border-[#2e7d32]"
                          )}
                        >
                          {form.checklist[item] === 'ok' && (
                            <div className={cn("bg-[#2e7d32] rounded-full border border-[#2e7d32]", isPdfMode ? "w-1.5 h-1.5" : "w-2.5 h-2.5")} />
                          )}
                        </div>
                      </div>
                    </td>
                    <td className={cn("border border-black p-1 text-center w-[8%]", isPdfMode ? "p-[1px]" : "p-0.5")}>
                      <div className="flex justify-center">
                        <div
                          onClick={() => handleCheck(item, 'nc')}
                          className={cn(
                            "border border-black rounded-full cursor-pointer transition-all flex items-center justify-center bg-white",
                            isPdfMode ? "w-3 h-3" : "w-5 h-5",
                            form.checklist[item] === 'nc' && "bg-[#ffebee] border-[#c62828]"
                          )}
                        >
                          {form.checklist[item] === 'nc' && (
                            <div className={cn("bg-[#c62828] rounded-full border border-[#c62828]", isPdfMode ? "w-1.5 h-1.5" : "w-2.5 h-2.5")} />
                          )}
                        </div>
                      </div>
                    </td>
                    <td className={cn("border border-black p-1 w-[49%]", isPdfMode && "p-[3px]")}>
                      {isPdfMode ? (
                        <span className="text-[9.5px] font-bold leading-normal text-black break-words block">{form.checklistObs[item] || ''}</span>
                      ) : (
                        <div className="relative w-full flex items-center">
                          <span className="hidden print:inline text-[9.5px] font-bold text-black break-words block">{form.checklistObs[item] || ''}</span>
                          <input
                            type="text"
                            value={form.checklistObs[item] || ''}
                            onChange={(e) => handleObsChange(item, e.target.value)}
                            className="w-full border-none bg-transparent outline-none text-[11px] font-bold print:hidden text-black"
                          />
                        </div>
                      )}
                    </td>

                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Implemento */}
          <div className={cn("border-2 border-black border-t-0 mb-1", isPdfMode && "mb-0.5")}>
            <table className="w-full border-collapse text-[12px] table-fixed">
              <tbody>
                {IMPLEMENTO_ITEMS.map((item, idx) => (
                  <tr key={item} className={cn("min-h-[20px]", idx % 2 === 1 ? "bg-[#fafafa]" : "bg-white", form.implemento[item] === 'nc' && "bg-[#fff3cd]")}>
                    <td className={cn("border border-black p-1 pl-1 font-bold w-[35%] overflow-hidden break-words text-[11px]", isPdfMode && "p-[3px] pl-1 text-[9.5px]")}>{item}</td>
                    <td className={cn("border border-black p-1 text-center w-[8%]", isPdfMode ? "p-[1px]" : "p-0.5")}>
                      <div className="flex justify-center">
                        <div
                          onClick={() => handleCheck(item, 'ok', true)}
                          className={cn(
                            "border border-black rounded-full cursor-pointer transition-all flex items-center justify-center bg-white",
                            isPdfMode ? "w-3 h-3" : "w-5 h-5",
                            form.implemento[item] === 'ok' && "bg-[#e8f5e9] border-[#2e7d32]"
                          )}
                        >
                          {form.implemento[item] === 'ok' && (
                            <div className={cn("bg-[#2e7d32] rounded-full border border-[#2e7d32]", isPdfMode ? "w-1.5 h-1.5" : "w-2.5 h-2.5")} />
                          )}
                        </div>
                      </div>
                    </td>
                    <td className={cn("border border-black p-1 text-center w-[8%]", isPdfMode ? "p-[1px]" : "p-0.5")}>
                      <div className="flex justify-center">
                        <div
                          onClick={() => handleCheck(item, 'nc', true)}
                          className={cn(
                            "border border-black rounded-full cursor-pointer transition-all flex items-center justify-center bg-white",
                            isPdfMode ? "w-3 h-3" : "w-5 h-5",
                            form.implemento[item] === 'nc' && "bg-[#ffebee] border-[#c62828]"
                          )}
                        >
                          {form.implemento[item] === 'nc' && (
                            <div className={cn("bg-[#c62828] rounded-full border border-[#c62828]", isPdfMode ? "w-1.5 h-1.5" : "w-2.5 h-2.5")} />
                          )}
                        </div>
                      </div>
                    </td>
                    <td className={cn("border border-black p-1 w-[49%]", isPdfMode && "p-[3px]")}>
                      {isPdfMode ? (
                        <span className="text-[9.5px] font-bold leading-normal text-black break-words block">{form.implementoObs[item] || ''}</span>
                      ) : (
                        <div className="relative w-full flex items-center">
                          <span className="hidden print:inline text-[9.5px] font-bold text-black break-words block">{form.implementoObs[item] || ''}</span>
                          <input
                            type="text"
                            value={form.implementoObs[item] || ''}
                            onChange={(e) => handleObsChange(item, e.target.value, true)}
                            className="w-full border-none bg-transparent outline-none text-[11px] font-bold print:hidden text-black"
                          />
                        </div>
                      )}
                    </td>

                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Observações Gerais */}
          <div className={cn("border-2 border-black border-t-0 mb-1", isPdfMode && "mb-0.5")}>
            <div className={cn("bg-[#e8e8e8] p-1 font-bold text-[14px] uppercase border-b border-black", isPdfMode && "p-0.5 text-[12px]")}>Observações Gerais</div>
            <div className="p-1">
              {isPdfMode ? (
                <div className="min-h-[40px] text-[10px] font-bold whitespace-pre-wrap text-black text-left">
                  {form.observacoes}
                </div>
              ) : (
                <div className="relative w-full text-left">
                  <div className="hidden print:block min-h-[40px] text-[10px] font-bold whitespace-pre-wrap text-black text-left">
                    {form.observacoes}
                  </div>
                  <textarea
                    id="observacoes"
                    value={form.observacoes}
                    onChange={handleInputChange}
                    className="w-full min-h-[60px] border border-gray-300 p-1 outline-none text-[12px] resize-none font-bold print:hidden text-black"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Assinaturas */}
          <div className="border-2 border-black border-t-0 grid grid-cols-2 signature-section">
            <div
              onClick={() => setModalType('motorista')}
              className={cn("p-3 text-center cursor-pointer relative min-h-[80px] border-r border-black", isPdfMode && "p-1 min-h-[50px]")}
            >
              <div className={cn("text-[12px] uppercase text-black mb-6 font-bold", isPdfMode && "mb-2 text-[10px]")}>MOTORISTA</div>
              {!form.assinaturaMotorista && (
                <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] text-gray-400 uppercase font-bold">Toque para assinar</span>
              )}
              {form.assinaturaMotorista && (
                <img src={form.assinaturaMotorista} className={cn("absolute top-8 left-1/2 -translate-x-1/2 max-h-[40px] max-w-[150px]", isPdfMode && "top-4 max-h-[30px]")} alt="Assinatura Motorista" />
              )}
              <div className={cn("border-t border-black pt-1 text-[12px] uppercase font-bold", isPdfMode && "text-[10px]")}>ASSINATURA</div>
            </div>
            <div
              onClick={() => setModalType('responsavel')}
              className={cn("p-3 text-center cursor-pointer relative min-h-[80px]", isPdfMode && "p-1 min-h-[50px]")}
            >
              <div className={cn("text-[12px] uppercase text-black mb-6 font-bold", isPdfMode && "mb-2 text-[10px]")}>RESPONSÁVEL</div>
              {!form.assinaturaResponsavel && (
                <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] text-gray-400 uppercase font-bold">Toque para assinar</span>
              )}
              {form.assinaturaResponsavel && (
                <img src={form.assinaturaResponsavel} className={cn("absolute top-8 left-1/2 -translate-x-1/2 max-h-[40px] max-w-[150px]", isPdfMode && "top-4 max-h-[30px]")} alt="Assinatura Responsável" />
              )}
              <div className={cn("border-t border-black pt-1 text-[12px] uppercase font-bold", isPdfMode && "text-[10px]")}>ASSINATURA</div>
            </div>
          </div>
        </div>
      </div>

      {/* Signature Modal */}
      <SignatureModal
        isOpen={!!modalType}
        onClose={() => setModalType(null)}
        onConfirm={handleSignature}
        title={modalType === 'motorista' ? 'Assinatura do Motorista' : 'Assinatura do Responsável'}
      />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 20, x: '-50%' }}
            className="fixed bottom-4 left-1/2 bg-[#1a1a1a] text-white px-5 py-2.5 rounded-full text-[11px] z-[2000] text-center w-[90%] max-w-xs shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
