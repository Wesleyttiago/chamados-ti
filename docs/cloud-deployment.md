# Implantação SaaS — identidade e dados na nuvem

Decisões confirmadas: multiempresa, e-mail/senha e Google/Microsoft, hospedagem cloud.
Proposta de provedor: Supabase Auth + PostgreSQL. Não há instância provisionada nesta entrega.

## Separação de ambientes

O GitHub Pages continua exclusivamente uma demo fictícia. Não conectar dados empresariais à aplicação publicada atual. O backend SQLite legado continua local, sem login; não expor sua porta na internet. A versão cloud será construída separadamente e não terá fallback para a demo.

A migração em `supabase/migrations/20261129000100_cloud_tenants.sql` destina-se a projeto Supabase novo, inicialmente staging. Não aponte para o SQLite nem importe registros antigos sem atribuição explícita a uma organização e usuário.

## Identidade

1. Criar ou selecionar projeto Supabase de homologação, definir região e orçamento com o responsável.
2. Habilitar confirmação de e-mail, política de senhas, recuperação, limites de autenticação e SMTP próprio.
3. Configurar Google e Azure/Microsoft no provedor com aplicativos OAuth próprios, redirect URLs exatas e domínio HTTPS. Não solicitar permissões além de identidade/e-mail.
4. Configurar MFA TOTP; a migração exige AAL2 para administradores, gestores e técnicos. Solicitantes precisam de e-mail verificado; MFA pode ser ampliada por política após homologação. A recuperação deve ser testada para não permitir bypass.
5. Integrar a versão cloud usando o SDK oficial e fluxo PKCE. Para produção, adotar arquitetura de sessão server-side/BFF com cookies HttpOnly, Secure, SameSite e proteção CSRF; não persistir senhas, segredos MFA ou chaves de serviço no navegador. Confirmar configuração de armazenamento/sessão do SDK antes de usar. O adaptador `src/cloud/services.js` recebe um cliente configurado; não inicializa SDK e não é utilizado pelo portal atual.
6. Criar telas de login, cadastro, confirmação, recuperação, MFA, seleção de empresa, aceitação de convite e administração. Não conceder papéis com base em dados fornecidos pelo navegador.

## Base multiempresa

- Organizações e vínculos de usuário com papéis, status ativo e setor; múltiplos vínculos possíveis.
- Cadastro de organização com e-mail confirmado e AAL2, administrador inicial e registro de auditoria. CNPJ é opcional, normalizado e verificado apenas no formato, não prova existência nem representação legal. Aprovação comercial, validação cadastral e quotas ainda precisam ser implementadas.
- Convites vinculados ao e-mail verificado, função, organização e prazo de 48h, token aleatório armazenado somente como hash, uso único; emissão por admin. A entrega por e-mail ainda não está integrada.
- Revogação de vínculo por admin, sem desativação do último administrador.
- Chamados escopados por organização; solicitante consulta os próprios, técnico/gestor/admin a fila da empresa. Técnicos assumem chamados não atribuídos; gestores/admin atribuem. Resolução exige descrição.
- Comentários públicos e internos, eventos estruturados, auditoria mínima. Ações de escrita somente via RPC autorizadas. Não existe exclusão direta de chamados nesta fase.
- RLS em todas as tabelas do núcleo, inclusive eventos e auditoria. Nenhuma chave de serviço no cliente.

## Homologação

Em ambiente descartável com Supabase CLI ou PostgreSQL compatível com Supabase Auth, aplique a migração e execute o script SQL de `supabase/tests/tenant_isolation.sql` usando um executor administrativo com suporte a SET ROLE. O teste cria identidades fictícias dentro de transação e reverte os dados. Nunca execute fixtures de autenticação no projeto de produção.

Além disso, execute `npm test` e `npm run build` no checkout. Valide fluxos de autenticação reais com e-mail de teste, Google, Microsoft e TOTP; verifique política de sessão, revogação, abuso, acesso cruzado e acesso anônimo com tokens reais. Asserções SQL não substituem testes HTTP nem análise de segurança.

## Próxima entrega

Conectar provedor, aplicar migração em staging, executar testes de autorização, integrar o SDK oficial e interfaces de login/empresa aos dois portais. Adaptar dashboard à base cloud, com métricas agregadas por tenant e eventos estruturados; integrar notificações, SLA, anexos privados, limites de consumo, backup/restore e observabilidade. Atribuição e estados adicionais serão refinados depois da homologação do núcleo.

Referências oficiais:
- https://supabase.com/docs/guides/auth
- https://supabase.com/docs/guides/auth/auth-mfa
- https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- https://supabase.com/docs/guides/auth/social-sign-in/auth-azure
- https://supabase.com/docs/guides/database/postgres/row-level-security
