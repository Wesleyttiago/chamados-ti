# Chamados TI — plano de evolução empresarial

Status: especificação técnica e critérios de aceite, não funcionalidades já implementadas.

## Princípios e perfis

Produto multiempresa (tenant por organização). Uma empresa pode ter unidades e setores. Perfis: administrador da empresa, gestor de TI, técnico e solicitante. Administração da plataforma separada dos dados operacionais, com acesso excepcional auditado. Convites por e-mail, ingresso controlado; nenhum usuário pode se promover sozinho. Uma identidade pode pertencer a mais de uma empresa somente mediante associação explícita.

| Perfil | Permissões |
| --- | --- |
| Solicitante | Abrir chamados próprios, consultar seu histórico público, complementar e avaliar atendimento |
| Técnico | Consultar fila autorizada da empresa/equipe, assumir ou receber chamados, trabalhar, comentar, registrar solução |
| Gestor | Distribuir e reatribuir chamados, configurar SLAs e filas, ver relatórios e indicadores |
| Administrador da empresa | Gerenciar cadastro, unidades, setores, membros e políticas de segurança |
| Administrador da plataforma | Gerenciar organizações e operação da plataforma, sem acesso rotineiro a conteúdo de chamados |

## P0 — bloqueadores para dados reais

- Identidade: provedor OIDC gerenciado ou corporativo, e-mail verificado, login, recuperação de conta, sessão revogável, MFA por passkey/WebAuthn ou TOTP; MFA obrigatória para perfis privilegiados. Recuperação com códigos de uso único e processo de suporte auditado. SMS não como fator preferencial. Nunca salvar senha, token ou segredo de MFA em localStorage.
- Sessão: backend valida assinatura, emissor, audiência, expiração e associação ao tenant; preferir sessão em cookie HttpOnly/Secure/SameSite com proteção CSRF e rotação. Rate limiting, mensagens de erro genéricas, encerramento de sessão e revogação em desligamentos.
- Cadastro de organização: razão social, nome de exibição, CNPJ quando aplicável, e-mail responsável, fuso horário, unidades/setores; validação de dados e aprovação/convite do primeiro administrador. Validação de dígitos do CNPJ não prova existência ou representação legal. Sem coleta de dados desnecessários.
- Isolamento: company_id obrigatório em tabelas de negócio; backend extrai empresa da associação autenticada, nunca confia em company_id informado pelo cliente. Consultas, mutações, exportações, anexos e eventos sempre escopados; autorização por objeto e por ação. Solicitante não recebe chamados de terceiros; técnico não recebe de outra organização. Não usar hash de URL como autorização.
- Migração: banco versionado, backup antes de migração, quarentena dos registros legados sem titular/empresa. Ambiente demonstrativo separado da produção. Produção não deve criar seed fictício nem cair em modo demo quando a API falha.
- Transporte HTTPS, CORS estrito, limites de corpo, validação server-side, gestão de segredos, dependências atualizadas, logs sem credenciais, proteção contra abuso. Banco gerenciado (PostgreSQL recomendado para operação multiempresa); SQLite somente ambiente local/piloto controlado.
- LGPD: base legal e transparência, minimização, retenção, exportação e eliminação conforme política/obrigações legais, proteção de anexos; definir responsabilidades controlador/operador. Revisão de segurança e privacidade antes de produção.

Critérios: chamadas sem sessão = 401; papel sem permissão = 403; objetos de outro tenant = 404 ou rejeição consistente sem vazamento; teste de acesso cruzado inclusive por ID, comentário, anexos e CSV; MFA não burlável por recuperação ou rota direta. Nenhum segredo no repositório.

## P1 — operação de service desk

- Catálogo: incidente ou solicitação, categoria/subcategoria, impacto e urgência (prioridade calculada e ajustável com justificativa), descrição, anexos permitidos, unidade/setor. Protocolo gerado no servidor; prevenção de duplicação.
- Fila: responsável, equipe, assumir/atribuir/transferir, histórico de atribuição, motivo de transferência, controle de concorrência e atualização por versão. Estados: novo, triagem, atribuído/em atendimento, aguardando solicitante/terceiro, resolvido, fechado, reaberto e cancelado; transições autorizadas e justificadas. Não excluir chamado rotineiramente; arquivar conforme política.
- Comunicação: comentários públicos vs notas internas com autoria registrada pelo servidor, notificações in-app e e-mail em criação, atribuição, atualização, prazo e solução. Retentativas e preferências; não incluir dados sensíveis em e-mail.
- SLA: metas de primeira resposta e resolução por prioridade/serviço; expediente, feriados, fuso, pausas documentadas e escalonamento. Datas calculadas no servidor; não confundir antiguidade de 24h com violação de SLA.
- Resolução: solução obrigatória, confirmação do solicitante, janela de reabertura e satisfação (CSAT).
- Anexos: armazenamento privado, limite de tamanho, tipo permitido, inspeção antimalware, URLs temporárias e autorização no download.
- Dashboard: backlog por status e prioridade, novos e resoluções por período, tendência, pendências por categoria, fila crítica, tempo de espera; após novos campos: SLA, primeira resposta, tempo de resolução, carga por técnico, não atribuídos, CSAT. Métricas com definição, fuso e intervalo; distinguir ausência de dados de zero. Atualização automática com indicador de última leitura e falha.
- Relatórios e exportações com filtros, autorização por tenant, auditoria e prevenção de fórmula CSV.

## P2 — confiabilidade e escalabilidade

- API documentada, paginação e índices por tenant/status/updated_at, métricas agregadas pelo servidor; SSE/WebSocket opcional com autorização e reconexão, fallback de polling; evitar devolver toda a base a cada atualização.
- Auditoria append-only com actor_id, tenant_id, ação, objeto, data e contexto mínimo. Eventos estruturados com status anterior/posterior, não inferência por texto.
- Monitoramento: health/readiness, erros, latência, disponibilidade e alertas; testes de restauração; backups criptografados; ambientes de staging/produção, CI/CD, rollback, revisão de código e testes de autorização.
- Acessibilidade, responsividade, estados de erro/carregamento/vazio, suporte a teclado e leitor de tela.
- Base de conhecimento, FAQ, inventário/ativos, integrações corporativas e automações depois do núcleo.

## Modelo de dados proposto

organizations, users, memberships (organization_id, user_id, role), departments, teams, team_members, tickets (organization_id, requester_user_id, assigned_user_id, status, impact, urgency, priority, version, created_at, first_response_at, resolved_at), ticket_events (organization_id, actor_id, visibility, event_type, status_from, status_to), sla_policies, sla_instances, attachments, notifications, audit_events. Todas as relações de negócio devem preservar tenant consistente, inclusive chaves estrangeiras compostas quando aplicável.

## Sequência de entrega

1. Definir implantação e provedor de identidade, criar ambiente de staging e critérios de aceite P0.
2. Cadastro/convites/membros, autenticação e MFA, autorização e isolamento; migração de dados e testes de acesso cruzado.
3. Filas, técnicos, atribuição, transições, auditoria e comentários públicos/internos.
4. SLA, notificações, anexos, relatórios e dashboard com métricas reais de SLA/carga.
5. Segurança, privacidade, carga, recuperação, homologação com usuários e publicação.

## Entrega atual: dashboard

A interface atual calcula indicadores a partir do repositório existente. O gráfico usa os sete dias do calendário local do navegador, conta criação e eventos de resolução reconhecidos pelo formato canônico do histórico; reaberturas podem gerar mais de uma resolução. Pendência de 24h é antiguidade, não SLA. Atualização a cada 5 s via API (demo: evento de storage, foco e verificação de 30 s), sem alegar tempo real por push. Não há dados de atribuição, autenticação, SLA ou CSAT disponíveis ainda; não são simulados como indicadores de produção.

## Decisões a validar com o contratante

- Uma empresa ou SaaS comercial para múltiplas empresas? Proposta atual: multiempresa, com isolamento obrigatório.
- Provedor de identidade (Microsoft Entra ID/Google Workspace/serviço OIDC), domínio e modelo de convites.
- Jornada de suporte, feriados, metas de SLA e responsáveis por equipe.
- Hospedagem, volume estimado, retenção, orçamento e regras de privacidade.

A publicação pública permanece demonstração até homologação P0; não cadastrar dados reais.
