import React, { useState, useEffect, useRef } from 'react';
import { Mail, FileText, Printer, Save, Download, Wifi, WifiOff, MessageCircle, Share2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import emailjs from '@emailjs/browser';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { cn } from './lib/utils';
import { CHECKLIST_ITEMS, IMPLEMENTO_ITEMS, PLACAS, EMAILJS_CONFIG } from './constants';
import { SignatureModal } from './components/SignatureModal';

export interface PneuState {
  nFogo: string;
  dot: string;
  libras: string;
  sulcos: string;
  marca: string;
  modelo: string;
  qtdRec: string;
}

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
  tipoVeiculo: 'mobi' | 'fiorino' | 'munck';
  pneus: Record<string, PneuState>;
}

const INITIAL_PNEU: PneuState = {
  nFogo: '',
  dot: '',
  libras: '',
  sulcos: '',
  marca: '',
  modelo: '',
  qtdRec: ''
};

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
  tipoVeiculo: 'munck',
  pneus: {
    dianteiro_esquerdo: { ...INITIAL_PNEU },
    dianteiro_direito: { ...INITIAL_PNEU },
    tras_esquerdo_interno: { ...INITIAL_PNEU },
    tras_esquerdo_externo: { ...INITIAL_PNEU },
    tras_direito_interno: { ...INITIAL_PNEU },
    tras_direito_externo: { ...INITIAL_PNEU },
    estepe: { ...INITIAL_PNEU }
  }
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

  const handlePneuChange = (pos: string, field: keyof PneuState, value: string) => {
    setForm(prev => ({
      ...prev,
      pneus: {
        ...prev.pneus,
        [pos]: {
          ...prev.pneus[pos],
          [field]: value
        }
      }
    }));
  };

  const getSummaryMessage = () => {
    const ncs = Object.entries(form.checklist)
      .filter(([_, status]) => status === 'nc')
      .map(([item]) => `- ${item}${form.checklistObs[item] ? `: ${form.checklistObs[item]}` : ''}`);
    
    const implNcs = Object.entries(form.implemento)
      .filter(([_, status]) => status === 'nc')
      .map(([item]) => `- ${item}${form.implementoObs[item] ? `: ${form.implementoObs[item]}` : ''}`);

    const veiculosLabels = {
      mobi: 'Fiat Mobi (Leve)',
      fiorino: 'Fiat Fiorino (Leve)',
      munck: 'Caminhão Munck (Semi-Pesado)'
    };

    let message = `*Checklist de Veículo - Vertical Locações*\n\n`;
    message += `*Veículo:* ${veiculosLabels[form.tipoVeiculo]}\n`;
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
      try {
        const parsed = JSON.parse(saved);
        setForm(prev => ({
          ...prev,
          ...parsed,
          pneus: parsed.pneus ? { ...prev.pneus, ...parsed.pneus } : prev.pneus,
          tipoVeiculo: parsed.tipoVeiculo || prev.tipoVeiculo
        }));
        showToast('Dados carregados!');
      } catch (err) {
        showToast('Erro ao carregar dados salvos.');
      }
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

  const renderTireBox = (pos: string, label: string) => {
    const fields: { key: keyof PneuState; label: string; placeholder?: string }[] = [
      { key: 'nFogo', label: 'Nº FOGO:' },
      { key: 'dot', label: 'DOT:' },
      { key: 'libras', label: 'LIBRAS:' },
      { key: 'sulcos', label: 'SULCOS:', placeholder: 'I  I' },
      { key: 'marca', label: 'MARCA:' },
      { key: 'modelo', label: 'MODELO:' },
      { key: 'qtdRec', label: 'QTD.REC:' },
    ];

    return (
      <div className="border border-black p-1 bg-white text-[10px] rounded shadow-none">
        <div className="bg-gray-100 border-b border-black text-black font-extrabold text-center uppercase py-0.5 mb-1 text-[9px] print:text-[8px]">
          {label}
        </div>
        <table className="w-full text-left font-bold border-collapse">
          <tbody>
            {fields.map((field, fIdx) => (
              <tr key={field.key} className={cn("border-b border-gray-100", fIdx === fields.length - 1 && "border-b-0")}>
                <td className="w-[35%] py-0.5 text-gray-500 text-[8px] uppercase whitespace-nowrap">{field.label}</td>
                <td className="w-[65%] py-0.5 pl-1">
                  {isPdfMode ? (
                    <span className="text-[9.5px] font-bold text-black block min-h-[14px]">
                      {form.pneus[pos]?.[field.key] || ''}
                    </span>
                  ) : (
                    <input
                      type="text"
                      value={form.pneus[pos]?.[field.key] || ''}
                      onChange={(e) => handlePneuChange(pos, field.key, e.target.value)}
                      placeholder={field.placeholder}
                      className="w-full bg-transparent border-none outline-none font-bold text-[10px] uppercase text-black p-0 min-h-0 h-4 focus:bg-yellow-50/50"
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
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

        {/* Seleção do Veículo */}
        <div className="bg-[#1e1e1e] text-white p-4 sm:p-5 rounded-lg border border-gray-800 mb-4 print:hidden">
          <div className="font-sans font-medium text-[14px] uppercase tracking-wider text-yellow-500 pb-2 mb-4 border-b border-gray-800 flex items-center justify-between">
            <span>Selecione o Veículo para Checklist</span>
            <span className="bg-yellow-500/10 text-yellow-500 border border-yellow-500/20 px-2 py-0.5 rounded text-[9px] font-extrabold uppercase">Representação em Vídeo</span>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Fiat Mobi */}
            <button 
              onClick={() => setForm(prev => ({ ...prev, tipoVeiculo: 'mobi' }))}
              className={cn(
                "border rounded-lg p-3 text-left transition-all hover:bg-gray-800/50 relative overflow-hidden flex flex-col justify-between group",
                form.tipoVeiculo === 'mobi' ? "border-[#d4a017] bg-yellow-500/5 ring-1 ring-[#d4a017]" : "border-gray-800 bg-black/30"
              )}
            >
              <span className="absolute top-2 right-2 z-10 bg-green-600/90 text-white text-[8px] font-extrabold px-1.5 py-0.5 rounded uppercase">LEVE</span>
              <div className="w-full h-24 bg-gray-900 rounded overflow-hidden mb-2 relative">
                <video 
                  src="https://assets.mixkit.co/videos/preview/mixkit-modern-white-car-driving-in-the-city-43283-large.mp4"
                  className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                  autoPlay
                  loop
                  muted
                  playsInline
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
                <span className="absolute bottom-1.5 left-2 text-white font-extrabold text-[12px] uppercase">Fiat Mobi</span>
              </div>
              <p className="text-[10px] text-gray-400 font-bold leading-normal mb-2">
                Veículo de passeio leve. Inclui apenas o checklist padrão.
              </p>
              <div className={cn(
                "w-full text-center py-1 rounded text-[9px] font-bold uppercase transition-colors",
                form.tipoVeiculo === 'mobi' ? "bg-[#d4a017] text-black" : "bg-gray-800 text-gray-400 group-hover:text-white"
              )}>
                {form.tipoVeiculo === 'mobi' ? "✓ Selecionado" : "Selecionar"}
              </div>
            </button>

            {/* Fiat Fiorino */}
            <button 
              onClick={() => setForm(prev => ({ ...prev, tipoVeiculo: 'fiorino' }))}
              className={cn(
                "border rounded-lg p-3 text-left transition-all hover:bg-gray-800/50 relative overflow-hidden flex flex-col justify-between group",
                form.tipoVeiculo === 'fiorino' ? "border-[#d4a017] bg-yellow-500/5 ring-1 ring-[#d4a017]" : "border-gray-800 bg-black/30"
              )}
            >
              <span className="absolute top-2 right-2 z-10 bg-green-600/90 text-white text-[8px] font-extrabold px-1.5 py-0.5 rounded uppercase">LEVE</span>
              <div className="w-full h-24 bg-gray-900 rounded overflow-hidden mb-2 relative">
                <video 
                  src="https://assets.mixkit.co/videos/preview/mixkit-white-van-driving-on-a-road-41712-large.mp4"
                  className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                  autoPlay
                  loop
                  muted
                  playsInline
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
                <span className="absolute bottom-1.5 left-2 text-white font-extrabold text-[12px] uppercase">Fiat Fiorino</span>
              </div>
              <p className="text-[10px] text-gray-400 font-bold leading-normal mb-2">
                Furgão leve de carga. Inclui apenas o checklist padrão.
              </p>
              <div className={cn(
                "w-full text-center py-1 rounded text-[9px] font-bold uppercase transition-colors",
                form.tipoVeiculo === 'fiorino' ? "bg-[#d4a017] text-black" : "bg-gray-800 text-gray-400 group-hover:text-white"
              )}>
                {form.tipoVeiculo === 'fiorino' ? "✓ Selecionado" : "Selecionar"}
              </div>
            </button>

            {/* Caminhão Munck */}
            <button 
              onClick={() => setForm(prev => ({ ...prev, tipoVeiculo: 'munck' }))}
              className={cn(
                "border rounded-lg p-3 text-left transition-all hover:bg-gray-800/50 relative overflow-hidden flex flex-col justify-between group",
                form.tipoVeiculo === 'munck' ? "border-[#d4a017] bg-yellow-500/5 ring-1 ring-[#d4a017]" : "border-gray-800 bg-black/30"
              )}
            >
              <span className="absolute top-2 right-2 z-10 bg-red-600/90 text-white text-[8px] font-extrabold px-1.5 py-0.5 rounded uppercase">PESADO</span>
              <div className="w-full h-24 bg-gray-900 rounded overflow-hidden mb-2 relative">
                <video 
                  src="https://assets.mixkit.co/videos/preview/mixkit-heavy-truck-driving-on-the-highway-42263-large.mp4"
                  className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                  autoPlay
                  loop
                  muted
                  playsInline
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
                <span className="absolute bottom-1.5 left-2 text-white font-extrabold text-[12px] uppercase">Caminhão Munck</span>
              </div>
              <p className="text-[10px] text-gray-400 font-bold leading-normal mb-2">
                Veículo pesado de carga. Inclui Implementos e Controle de Pneus.
              </p>
              <div className={cn(
                "w-full text-center py-1 rounded text-[9px] font-bold uppercase transition-colors",
                form.tipoVeiculo === 'munck' ? "bg-[#d4a017] text-black" : "bg-gray-800 text-gray-400 group-hover:text-white"
              )}>
                {form.tipoVeiculo === 'munck' ? "✓ Selecionado" : "Selecionar"}
              </div>
            </button>
          </div>
        </div>

        {/* Ficha A4 */}
        <div 
          ref={fichaRef} 
          className={cn(
            "w-full print:shadow-none print:p-0 print:m-0 notranslate font-bold a4-preview-container flex flex-col gap-6",
            !isPdfMode && "mx-auto max-w-[210mm]",
            isPdfMode && "pdf-container pdf-compact shadow-none"
          )} 
          translate="no"
        >
          
          {/* Page 1 */}
          <div className="pdf-page bg-white w-full flex flex-col justify-between border border-gray-300 shadow-2xl p-4 sm:p-8 print:border-none print:shadow-none print:p-0">
            <div>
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
                  <span className={cn("text-[13px]", isPdfMode && "text-[12px]")}>
                    {form.tipoVeiculo === 'munck' ? 'Veículos Semi-Pesado' : 'Veículos Leves'}
                  </span>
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
            {/* Row 3: Veículo Selecionado */}
            <div className="grid grid-cols-1 border-t border-black bg-gray-50 p-1 flex items-center">
              <div className="flex items-center gap-2 pl-1">
                <span className={cn("font-bold text-[11px] uppercase whitespace-nowrap", isPdfMode && "text-[10px]")}>VEÍCULO SELECIONADO:</span>
                <span className="text-[12px] font-extrabold text-black uppercase">
                  {form.tipoVeiculo === 'mobi' && 'Fiat Mobi (Veículo Leve)'}
                  {form.tipoVeiculo === 'fiorino' && 'Fiat Fiorino (Veículo Leve)'}
                  {form.tipoVeiculo === 'munck' && 'Caminhão Munck (Veículo Semi-Pesado)'}
                </span>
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
          {form.tipoVeiculo === 'munck' && (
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
          )}

          {/* If light vehicle, render Observações + Assinaturas directly on Page 1 */}
          {form.tipoVeiculo !== 'munck' && (
            <>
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
            </>
          )}

            </div>
          </div>

          {/* Page 2 (Only for Munck) */}
          {form.tipoVeiculo === 'munck' && (
            <div className="pdf-page bg-white w-full flex flex-col justify-between border border-gray-300 shadow-2xl p-4 sm:p-8 mt-4 border-t border-dashed border-gray-300 print:mt-0 print:border-none print:pt-0 print:p-0 print:shadow-none">
              <div>
                {/* Page break for printing of tires section and signatures */}
                <div className="page-break" />

                {/* Page 2 Header */}
                <div className={cn("border-2 border-black mb-1 mt-4 print:mt-0", isPdfMode && "mb-0.5 pdf-header")}>
                  <div className="grid grid-cols-[1fr_3fr]">
                    {/* Logo Column */}
                    <div className={cn("flex items-center justify-center p-2 border-r border-black", isPdfMode && "p-1")}>
                      {logoBase64 ? (
                        <img src={logoBase64} alt="Vertical Locações" className={cn("max-h-16 w-auto object-contain", isPdfMode && "max-h-10")} referrerPolicy="no-referrer" />
                      ) : (
                        <div className="w-24 h-10 bg-gray-100 flex items-center justify-center text-[8px] text-gray-400">Carregando Logo...</div>
                      )}
                    </div>

                    {/* Info Column */}
                    <div className="flex flex-col">
                      {/* Title Row */}
                      <div className={cn("flex flex-col items-center justify-center text-center p-1.5 border-b border-black bg-[#e8e8e8]", isPdfMode && "p-0.5")}>
                        <h1 className={cn("font-bold text-[14px] uppercase", isPdfMode && "text-[12px]")}>Controle de Pneus</h1>
                        <span className={cn("text-[11px]", isPdfMode && "text-[10px]")}>Veículos Semi-Pesado</span>
                      </div>
                      
                      {/* Meta Row */}
                      <div className="grid grid-cols-3 h-full">
                        <div className={cn("p-0.5 border-r border-black flex items-center justify-center text-[10px] font-bold", isPdfMode && "p-0.5 text-[8.5px]")}>
                          COD: FORM-01
                        </div>
                        <div className={cn("p-0.5 border-r border-black flex items-center justify-center text-[10px] font-bold", isPdfMode && "p-0.5 text-[8.5px]")}>
                          Elaboração: 18/12/24
                        </div>
                        <div className={cn("p-0.5 flex items-center justify-center text-[10px] font-bold", isPdfMode && "p-0.5 text-[8.5px]")}>
                          Revisão: 00
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Checklist de Pneus */}
                <div className={cn("border-2 border-black mb-1", isPdfMode && "mb-0.5")}>
                  <div className={cn("bg-[#e8e8e8] p-1 font-bold text-[13px] uppercase border-b border-black text-center", isPdfMode && "p-0.5 text-[11px]")}>
                    Controle Visual e Técnico de Pneus
                  </div>
                  
                  {/* Visual Axle and Card Layout */}
                  <div className="p-2 bg-white">
                    <div className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr_1.2fr] print:grid-cols-[1.2fr_1fr_1.2fr] gap-2 items-center">
                      
                      {/* Column 1: Left Tires */}
                      <div className="flex flex-col gap-2">
                        {renderTireBox('dianteiro_esquerdo', 'DIANTEIRO ESQUERDO')}
                        {renderTireBox('tras_esquerdo_interno', 'TRAS. ESQ. INTERNO')}
                        {renderTireBox('tras_esquerdo_externo', 'TRAS. ESQ. EXTERNO')}
                      </div>

                      {/* Column 2: Center Axle SVG + Estepe */}
                      <div className="flex flex-col gap-2 items-center justify-center">
                        <div className="w-full max-w-[130px] mx-auto opacity-95 print:opacity-100">
                          <svg viewBox="0 0 160 300" className="w-full h-auto mx-auto text-gray-700">
                            {/* Cabina Outline */}
                            <rect x="55" y="10" width="50" height="30" rx="4" fill="#f3f4f6" stroke="black" strokeWidth="1.5" />
                            <line x1="55" y1="22" x2="105" y2="22" stroke="black" strokeWidth="1" />
                            
                            {/* Chassis Frame */}
                            <line x1="70" y1="40" x2="70" y2="230" stroke="black" strokeWidth="2.5" />
                            <line x1="90" y1="40" x2="90" y2="230" stroke="black" strokeWidth="2.5" />
                            
                            {/* Front Axle */}
                            <line x1="40" y1="65" x2="120" y2="65" stroke="black" strokeWidth="2" />
                            <rect x="30" y="52" width="10" height="26" rx="2" fill="#1f2937" stroke="black" strokeWidth="1" />
                            <rect x="120" y="52" width="10" height="26" rx="2" fill="#1f2937" stroke="black" strokeWidth="1" />
                            
                            {/* Rear Axle 1 */}
                            <line x1="40" y1="140" x2="120" y2="140" stroke="black" strokeWidth="2" />
                            <circle cx="80" cy="140" r="8" fill="#e5e7eb" stroke="black" strokeWidth="1.5" />
                            <rect x="23" y="127" width="8" height="26" rx="1.5" fill="#1f2937" stroke="black" strokeWidth="1" />
                            <rect x="32" y="127" width="8" height="26" rx="1.5" fill="#1f2937" stroke="black" strokeWidth="1" />
                            <rect x="120" y="127" width="8" height="26" rx="1.5" fill="#1f2937" stroke="black" strokeWidth="1" />
                            <rect x="129" y="127" width="8" height="26" rx="1.5" fill="#1f2937" stroke="black" strokeWidth="1" />
                            
                            {/* Rear Axle 2 */}
                            <line x1="40" y1="185" x2="120" y2="185" stroke="black" strokeWidth="2" />
                            <circle cx="80" cy="185" r="7" fill="#e5e7eb" stroke="black" strokeWidth="1.5" />
                            <rect x="23" y="172" width="8" height="26" rx="1.5" fill="#1f2937" stroke="black" strokeWidth="1" />
                            <rect x="32" y="172" width="8" height="26" rx="1.5" fill="#1f2937" stroke="black" strokeWidth="1" />
                            <rect x="120" y="172" width="8" height="26" rx="1.5" fill="#1f2937" stroke="black" strokeWidth="1" />
                            <rect x="129" y="172" width="8" height="26" rx="1.5" fill="#1f2937" stroke="black" strokeWidth="1" />

                            {/* Pointers */}
                            <path d="M 35,65 Q 10,75 5,90" stroke="#d4a017" strokeWidth="1" fill="none" strokeDasharray="2,1" />
                            <path d="M 125,65 Q 150,75 155,90" stroke="#d4a017" strokeWidth="1" fill="none" strokeDasharray="2,1" />
                          </svg>
                        </div>
                        
                        {renderTireBox('estepe', 'ESTEPE')}
                      </div>

                      {/* Column 3: Right Tires */}
                      <div className="flex flex-col gap-2">
                        {renderTireBox('dianteiro_direito', 'DIANTEIRO DIREITO')}
                        {renderTireBox('tras_direito_interno', 'TRAS. DIR. INTERNO')}
                        {renderTireBox('tras_direito_externo', 'TRAS. DIR. EXTERNO')}
                      </div>

                    </div>
                  </div>
                </div>

                {/* Observações Gerais */}
                <div className={cn("border-2 border-black mb-1", isPdfMode && "mb-0.5")}>
                  <div className={cn("bg-[#e8e8e8] p-1 font-bold text-[14px] uppercase border-b border-black", isPdfMode && "p-0.5 text-[12px]")}>Observações Gerais</div>
                  <div className="p-1">
                    {isPdfMode ? (
                      <div className="min-h-[50px] text-[10px] font-bold whitespace-pre-wrap text-black text-left">
                        {form.observacoes}
                      </div>
                    ) : (
                      <div className="relative w-full text-left">
                        <div className="hidden print:block min-h-[50px] text-[10px] font-bold whitespace-pre-wrap text-black text-left">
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
                <div className="border-2 border-black grid grid-cols-2 signature-section">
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
          )}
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
