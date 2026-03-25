import React, { useState, useEffect, useRef } from 'react';
import { Mail, FileText, Printer, Save, Download, Wifi, WifiOff, MessageCircle, Share2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import emailjs from '@emailjs/browser';
// @ts-ignore
import html2pdf from 'html2pdf.js';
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

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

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

  const compartilharArquivo = async () => {
    if (!fichaRef.current) return;
    
    const summary = getSummaryMessage();

    try {
      showToast('Gerando PDF para compartilhar...');
      const opt = {
        margin: 10,
        filename: `checklist_${form.placa || 'veiculo'}_${form.data}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const }
      };

      // Gera o Blob do PDF
      const pdfBlob = await html2pdf().set(opt).from(fichaRef.current).output('blob');
      const file = new File([pdfBlob], opt.filename, { type: 'application/pdf' });

      // Verifica se o navegador suporta a API de compartilhamento
      if (navigator.share) {
        try {
          // Tenta compartilhar o arquivo PDF diretamente
          // Nota: Alguns navegadores/WebViews (especialmente em APKs) podem ter restrições com arquivos
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: 'Checklist de Veículo',
              text: summary
            });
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
    if (!fichaRef.current) return null;
    showToast('Gerando PDF...');
    const opt = {
      margin: 10,
      filename: `checklist_${form.placa || 'veiculo'}_${form.data}.pdf`,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm' as const, format: 'a4' as const, orientation: 'portrait' as const }
    };
    
    const worker = html2pdf().set(opt).from(fichaRef.current);
    if (shouldSave) {
      await worker.save();
      return null;
    } else {
      return await worker.outputPdf('datauristring');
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
          "text-center p-2 mb-3 rounded font-bold uppercase tracking-wider border",
          isOnline ? "bg-[#e8f5e9] text-[#2e7d32] border-[#2e7d32]" : "bg-[#ffebee] text-[#c62828] border-[#c62828]"
        )}>
          {isOnline ? (
            <span className="flex items-center justify-center gap-2"><Wifi size={14} /> Online - Pronto para envio</span>
          ) : (
            <span className="flex items-center justify-center gap-2"><WifiOff size={14} /> Offline - Salvamento Local Ativo</span>
          )}
        </div>

        {/* Share Section */}
        <div className="bg-white p-4 rounded border-2 border-black mb-4 flex justify-center">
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
        <div className="flex flex-wrap gap-2 mb-4">
          <button onClick={() => gerarPDF(true)} className="flex-1 sm:flex-none bg-[#d4a017] text-black px-4 py-3 rounded font-bold flex items-center justify-center gap-2 hover:bg-[#b88a14] transition-colors">
            <Download size={14} /> PDF
          </button>
          <button onClick={() => window.print()} className="flex-1 sm:flex-none bg-white text-black border-2 border-black px-4 py-3 rounded font-bold flex items-center justify-center gap-2 hover:bg-gray-100 transition-colors">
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
        <div ref={fichaRef} className="bg-white w-full mx-auto p-3 sm:p-10 shadow-2xl print:shadow-none print:p-0 print:m-0 notranslate" translate="no">
          
          {/* Header */}
          <div className="border-2 border-black mb-1">
            <div className="grid grid-cols-[1fr_1.5fr_1fr] border-b border-black">
              <div className="p-2 flex items-center justify-center text-center border-r border-black font-bold text-[14px] uppercase">
                <img src="/logo.png" alt="Vertical Locações" className="max-h-20 w-auto object-contain" referrerPolicy="no-referrer" />
              </div>
              <div className="p-2 flex flex-col items-center justify-center text-center border-r border-black bg-[#e8e8e8]">
                <h1 className="font-bold text-[14px] uppercase">Check-List de Veículos</h1>
                <span className="text-[12px]">Veículos Semi-Pesado</span>
              </div>
              <div className="p-2 flex items-center justify-center text-[12px]">
                <strong>CÓDIGO:</strong> FORM-01
              </div>
            </div>
            <div className="grid grid-cols-4 text-[12px]">
              <div className="p-1 border-r border-black">
                <span className="text-[10px] uppercase text-gray-500 block">Elaboração</span>
                <input type="text" className="w-full border-b border-gray-300 focus:border-black outline-none bg-transparent" defaultValue="12/03/96" />
              </div>
              <div className="p-1 border-r border-black">
                <span className="text-[10px] uppercase text-gray-500 block">Revisão</span>
                <input type="text" className="w-full border-b border-gray-300 focus:border-black outline-none bg-transparent" defaultValue="--" />
              </div>
              <div className="p-1 border-r border-black">
                <span className="text-[10px] uppercase text-gray-500 block">Aprovação</span>
                <input type="text" className="w-full border-b border-gray-300 focus:border-black outline-none bg-transparent" defaultValue="--" />
              </div>
              <div className="p-1 flex items-center justify-center">
                Página 1/1
              </div>
            </div>
          </div>

          {/* Dados do Veículo */}
          <div className="border-2 border-black border-t-0 mb-1">
            <div className="bg-[#e8e8e8] p-1 font-bold text-[14px] uppercase border-b border-black">Dados do Veículo</div>
            <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr_1.5fr]">
              <div className="p-1 border-r border-black border-b border-black">
                <span className="text-[10px] uppercase text-gray-500 block mb-0.5">Motorista</span>
                <input type="text" id="motorista" value={form.motorista} onChange={handleInputChange} className="w-full border-b border-gray-300 focus:border-black outline-none bg-transparent text-[12px]" />
              </div>
              <div className="p-1 border-r border-black border-b border-black">
                <span className="text-[10px] uppercase text-gray-500 block mb-0.5">Data</span>
                <input type="date" id="data" value={form.data} onChange={handleInputChange} className="w-full border-b border-gray-300 focus:border-black outline-none bg-transparent text-[12px]" />
              </div>
              <div className="p-1 border-r border-black border-b border-black">
                <span className="text-[10px] uppercase text-gray-500 block mb-0.5">KM</span>
                <input type="number" id="km" value={form.km} onChange={handleInputChange} className="w-full border-b border-gray-300 focus:border-black outline-none bg-transparent text-[12px]" />
              </div>
              <div className="p-1 border-r border-black border-b border-black">
                <span className="text-[10px] uppercase text-gray-500 block mb-0.5">Placa</span>
                <select id="placa" value={form.placa} onChange={handleInputChange} className="w-full border-b border-gray-300 focus:border-black outline-none bg-transparent text-[12px] appearance-none cursor-pointer">
                  <option value="">Selecione...</option>
                  {PLACAS.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="p-1 border-b border-black">
                <span className="text-[10px] uppercase text-gray-500 block mb-0.5">Combustível</span>
                <div className="flex gap-0.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map(level => (
                    <div
                      key={level}
                      onClick={() => handleCombustivel(level)}
                      className={cn(
                        "w-3 h-4 border border-black cursor-pointer transition-colors",
                        form.combustivel >= level ? "bg-[#2e7d32]" : "bg-white"
                      )}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Checklist */}
          <div className="border-2 border-black border-t-0 mb-1">
            <div className="bg-[#e8e8e8] p-1 font-bold text-[14px] uppercase">Itens de Verificação</div>
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-black p-1 text-left pl-1 w-[40%] uppercase font-bold text-[10px]">Item</th>
                  <th className="border border-black p-1 uppercase font-bold text-[10px]">C</th>
                  <th className="border border-black p-1 uppercase font-bold text-[10px]">N.C.</th>
                  <th className="border border-black p-1 uppercase font-bold text-[10px]">Obs</th>
                </tr>
              </thead>
              <tbody>
                {CHECKLIST_ITEMS.map((item, idx) => (
                  <tr key={item} className={cn(idx % 2 === 1 ? "bg-[#fafafa]" : "bg-white", form.checklist[item] === 'nc' && "bg-[#fff3cd]")}>
                    <td className="border border-black p-1 pl-1">{item}</td>
                    <td className="border border-black p-1 text-center">
                      <div className="flex justify-center">
                        <div
                          onClick={() => handleCheck(item, 'ok')}
                          className={cn(
                            "w-4 h-4 border border-black rounded-full cursor-pointer",
                            form.checklist[item] === 'ok' && "bg-[#2e7d32] border-[#2e7d32]"
                          )}
                        />
                      </div>
                    </td>
                    <td className="border border-black p-1 text-center">
                      <div className="flex justify-center">
                        <div
                          onClick={() => handleCheck(item, 'nc')}
                          className={cn(
                            "w-4 h-4 border border-black rounded-full cursor-pointer",
                            form.checklist[item] === 'nc' && "bg-[#c62828] border-[#c62828]"
                          )}
                        />
                      </div>
                    </td>
                    <td className="border border-black p-1">
                      <input
                        type="text"
                        value={form.checklistObs[item] || ''}
                        onChange={(e) => handleObsChange(item, e.target.value)}
                        className="w-full border-none bg-transparent outline-none text-[11px]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Implemento */}
          <div className="border-2 border-black border-t-0 mb-1">
            <div className="bg-[#e8e8e8] p-1 font-bold text-[14px] uppercase">Implemento / Carroceria</div>
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-black p-1 text-left pl-1 w-[40%] uppercase font-bold text-[10px]">Item</th>
                  <th className="border border-black p-1 uppercase font-bold text-[10px]">OK</th>
                  <th className="border border-black p-1 uppercase font-bold text-[10px]">N.C.</th>
                  <th className="border border-black p-1 uppercase font-bold text-[10px]">Obs</th>
                </tr>
              </thead>
              <tbody>
                {IMPLEMENTO_ITEMS.map((item, idx) => (
                  <tr key={item} className={cn(idx % 2 === 1 ? "bg-[#fafafa]" : "bg-white", form.implemento[item] === 'nc' && "bg-[#fff3cd]")}>
                    <td className="border border-black p-1 pl-1">{item}</td>
                    <td className="border border-black p-1 text-center">
                      <div className="flex justify-center">
                        <div
                          onClick={() => handleCheck(item, 'ok', true)}
                          className={cn(
                            "w-4 h-4 border border-black rounded-full cursor-pointer",
                            form.implemento[item] === 'ok' && "bg-[#2e7d32] border-[#2e7d32]"
                          )}
                        />
                      </div>
                    </td>
                    <td className="border border-black p-1 text-center">
                      <div className="flex justify-center">
                        <div
                          onClick={() => handleCheck(item, 'nc', true)}
                          className={cn(
                            "w-4 h-4 border border-black rounded-full cursor-pointer",
                            form.implemento[item] === 'nc' && "bg-[#c62828] border-[#c62828]"
                          )}
                        />
                      </div>
                    </td>
                    <td className="border border-black p-1">
                      <input
                        type="text"
                        value={form.implementoObs[item] || ''}
                        onChange={(e) => handleObsChange(item, e.target.value, true)}
                        className="w-full border-none bg-transparent outline-none text-[11px]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Observações Gerais */}
          <div className="border-2 border-black border-t-0 mb-1">
            <div className="bg-[#e8e8e8] p-1 font-bold text-[14px] uppercase border-b border-black">Observações Gerais</div>
            <div className="p-1">
              <textarea
                id="observacoes"
                value={form.observacoes}
                onChange={handleInputChange}
                className="w-full min-h-[60px] border border-gray-300 p-1 outline-none text-[12px] resize-none"
              />
            </div>
          </div>

          {/* Assinaturas */}
          <div className="border-2 border-black border-t-0 grid grid-cols-2">
            <div
              onClick={() => setModalType('motorista')}
              className="p-3 text-center cursor-pointer relative min-h-[80px] border-r border-black"
            >
              <div className="text-[12px] uppercase text-gray-500 mb-6">Motorista</div>
              {!form.assinaturaMotorista && (
                <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] text-gray-400 uppercase">Toque para assinar</span>
              )}
              {form.assinaturaMotorista && (
                <img src={form.assinaturaMotorista} className="absolute top-8 left-1/2 -translate-x-1/2 max-h-[40px] max-w-[150px]" alt="Assinatura Motorista" />
              )}
              <div className="border-t border-black pt-1 text-[12px] uppercase">Assinatura</div>
            </div>
            <div
              onClick={() => setModalType('responsavel')}
              className="p-3 text-center cursor-pointer relative min-h-[80px]"
            >
              <div className="text-[12px] uppercase text-gray-500 mb-6">Responsável</div>
              {!form.assinaturaResponsavel && (
                <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] text-gray-400 uppercase">Toque para assinar</span>
              )}
              {form.assinaturaResponsavel && (
                <img src={form.assinaturaResponsavel} className="absolute top-8 left-1/2 -translate-x-1/2 max-h-[40px] max-w-[150px]" alt="Assinatura Responsável" />
              )}
              <div className="border-t border-black pt-1 text-[12px] uppercase">Assinatura</div>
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
