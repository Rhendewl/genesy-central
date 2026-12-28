# Relatório de resultados (tráfego pago + CRM)

Em **Tráfego › Contas › Gerar relatório**. Janela: `src/components/trafego/TrafficReportGenerator.tsx`.

| O que entra | Versão | PDF |
| --- | --- | --- |
| Só tráfego | Cliente | o de sempre, 1 página (`traffic-report-pdf.ts`) |
| Só tráfego | Genesy | `performance-report-pdf.ts`, sem as partes do CRM |
| Tráfego + CRM | Cliente | custos, leads, reservas, vendas e funil resumido |
| Tráfego + CRM | Genesy | tudo: etapas, pipelines, criativos, dias, idades, próximos passos |

**A versão Cliente nunca mostra criativo, público ou segmentação.** A API só envia `estrategia` na versão Genesy, o PDF ignora se vier, e há teste para isso.

## Como o lead é ligado à campanha (`POST /api/trafego/report/completo`)
1. Nome da campanha gravado no lead (sem diferenciar maiúsculas e acentos).
2. Se não bater: UTM do site ou formulário, ou o anúncio do aviso da Meta (`gideon_lead_origem`), que cobre campanha renomeada.

Entram os leads que **chegaram no período** (Brasília). `acao: "opcoes"` devolve as pipelines ativas com quantos leads receberam; as que receberam já vêm marcadas.

## Contas (`src/lib/performance-report.ts`)
- Várias pipelines na mesma campanha: lead copiado conta uma vez, na pipeline em que mais avançou.
- Funil: a etapa mais avançada a que o lead chegou, pela posição atual e pelo histórico. No-show, perda e espera não são avanço.
- Pipelines com as mesmas etapas mostram as etapas reais; com etapas diferentes, os marcos (contatado, qualificado, reunião agendada, realizada, reserva, venda), por `metric_type` ou pelo nome.
- Venda = lead que está hoje numa etapa de venda ganha. Reserva = está hoje numa etapa com "reserva" no nome.
- **Vendas digitadas** (quantidade, VGV e comissão, 5% por padrão): são o total do período e **substituem** as do CRM, sem somar. Valem só para aquele PDF; nada é gravado no CRM. Funcionam também em "Só tráfego pago". Nesse caso o funil para antes de "Venda".
- ROAS = comissão ÷ investimento, igual ao "ROAS VGC" do módulo VGV. O retorno sobre o VGV aparece como apoio.
- Idade não é guardada: é lida da Meta na hora. Se falhar, o PDF sai sem essa parte e a tela avisa.
- Só contas de anúncio conectadas. A foto do empreendimento (capa) fica no navegador, por cliente e empreendimento.
