# Implantação SaaS — identidade e dados na nuvem

Decisões confirmadas: multiempresa, e-mail/senha e Google/Microsoft, hospedagem cloud.
Proposta de provedor: Supabase Auth + PostgreSQL. Instância de homologação provisionada: chamados-ti, região São Paulo, projeto fwnnitdajwmnavwuznaw. Não é produção.

## Separação de ambientes

O GitHub Pages continua exclusivamente uma demo fictícia. Não conectar dados empresariais à aplicação publicada atual. O backend SQLite legado continua local, sem login; não expor sua porta na internet. A versão cloud será construída separadamente e não terá fallback para a demo.

A migração em `supabase/migrations/20261129185726_cloud_tenants.sql` destina-se a projeto Supabase novo, inicialmente staging. Não aponte para o SQLite nem importe registros antigos sem atribuição explícita a uma organização e usuário.

## Identidade

1. Criar ou selecionar projeto Supabase de homologação, definir região e orçamento com o responsável.
2. Habilitar confirmação de e-mail, política de senhas, recuperação, limites de autenticação e SMTP próprio.
3. Configurar Google e Azure/Microsoft no provedor com aplicativos OAuth próprios, redirect URLs exatas e domínio HTTPS. Não solicitar permissões além de identidade/e-mail.
4. Configurar MFA TOTP; a migração exige AAL2 para administradores, gestores e técnicos. Solicitantes precisam de e-mail verificado; MFA pode ser ampliada por política após homologação. A recuperação deve ser testada para não permitir bypass.
5. Integrar a versão cloud usando o SDK oficial e fluxo PKCE. Para produção, adotar arquitetura de sessão server-side/BFF com cookies HttpOnly, Secure, SameSite e proteção CSRF; não persistir senhas, segredos MFA ou chaves de serviço no navegador. Confirmar configuração de armazenamento/sessão do SDK antes de usar. O adaptador `src/cloud/services.js` recebe um cliente configurado pelo ambiente isolado `cloud-app/`. A demonstração pública não usa esse cliente. O protótipo de homologação utiliza sessionStorage e PKCE; produção ainda requer revisão de sessão/BFF.
6. Homologar as telas já implementadas de login, cadastro, confirmação, recuperação, MFA, seleção de empresa, aceitação de convite e administração. Não conceder papéis com base em dados fornecidos pelo navegador.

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

Validar configuração de Auth no Dashboard e executar build e testes de navegador. As migrações de staging, testes SQL, interfaces cloud e dashboard agregado já foram desenvolvidos; integrar notificações, SLA, anexos privados, limites de consumo, backup/restore e observabilidade. Atribuição e estados adicionais serão refinados depois da homologação do núcleo.

Referências oficiais:
- https://supabase.com/docs/guides/auth
- https://supabase.com/docs/guides/auth/auth-mfa
- https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- https://supabase.com/docs/guides/auth/social-sign-in/auth-azure
- https://supabase.com/docs/guides/database/postgres/row-level-security

## Executar o aplicativo cloud de homologação

Requer Node.js 24+. A pasta cloud-app tem dependências próprias e não modifica o build demonstrativo da raiz.

```bash
git switch feat/cloud-tenant-foundation
cd cloud-app
cp .env.example .env.local
npm install
npm run dev
```

Copie **somente a chave publicável** do projeto em Settings > API Keys para VITE_SUPABASE_PUBLISHABLE_KEY em .env.local. Nunca use service_role ou secret key. O endereço do projeto já está no exemplo. O primeiro npm install deve gerar package-lock.json; revise e versione esse lock antes de publicar. A dependência do SDK está fixada em 2.119.2, mas a instalação e o build não puderam ser executados neste ambiente sem acesso ao registro npm.

No Dashboard do Supabase, configure Site URL e Redirect URLs para http://127.0.0.1:5174/ durante a homologação local (exatamente a origem usada), confirme e-mail obrigatório, política de senha e TOTP. Para teste de confirmação e recuperação PKCE, abra os links no mesmo navegador/contexto em que o fluxo foi iniciado. Configure SMTP e limites de autenticação antes de liberar cadastros públicos.

Google/Microsoft: criar aplicações OAuth nas respectivas plataformas, adicionar callback mostrado no Supabase, configurar Client ID e segredo diretamente em Authentication > Providers. O login e o cadastro consultam os provedores ativos no Supabase. Após salvar as credenciais, recarregue a página para testar cada provedor. Para Microsoft, configure também a declaração opcional `xms_edov` no token de ID. Não enviar segredos ao GitHub.

### Aceite funcional

- Cadastro com e-mail de teste, confirmação e login; recuperação e MFA com autenticador.
- Cadastro da organização; convite privado de outro e-mail; aceitação e revogação.
- Login separado de solicitante e técnico; abrir, assumir, priorizar, iniciar e resolver.
- Verificar que a fila e o dashboard usam somente dados autorizados e se atualizam.
- Validar notas internas, filtros, paginação, dispositivos móveis e logout.
- Testar acesso sem sessão, AAL1, convite reutilizado e tentativa de acessar outra organização.
- O cloud não depende de localStorage para chamados. Sessão de homologação usa sessionStorage e é encerrada ao fechar a aba; isso não é a arquitetura final de produção.
- Não publicar o cloud nem utilizar dados empresariais reais antes da homologação de segurança, incluindo revisão de cadastro público, limites e recuperação MFA.

A consulta service_dashboard utiliza RLS e dados agregados do banco. As funções de escrita privilegiadas foram movidas para app_private; wrappers públicos são SECURITY INVOKER. O teste de isolamento com fixtures em transação foi reexecutado após a migração e o advisor de segurança não retornou alertas. Isso não é certificação de segurança.
