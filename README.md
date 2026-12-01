# ONG Animal

MVP acadêmico de adoção e apadrinhamento de pets. HTML, CSS, JavaScript, Node.js, Express e PostgreSQL.

## Executar

1. Instale Node.js (20 ou superior) e PostgreSQL.
2. Crie um banco vazio chamado `ong_animal` no pgAdmin ou com `createdb -U postgres ong_animal`.
3. Execute `banco.sql` nesse banco (no Query Tool do pgAdmin ou `psql -U postgres -d ong_animal -f banco.sql`). Se o banco já tiver as tabelas da equipe, pule este passo.
4. Copie `.env.example` para `.env` e ajuste a senha, usuário, host e nome do banco em DATABASE_URL. Use uma chave própria em SESSION_SECRET.
5. No terminal, dentro da pasta do projeto, execute:

```sh
npm install
npm run seed
npm start
```

6. Abra http://localhost:3000 no navegador. Não abra o HTML diretamente, pois as telas dependem da API.

## Contas fictícias

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Adotante | adotante@ong.local | Animal123 |
| Voluntário | voluntario@ong.local | Animal123 |
| Administrador | admin@ong.local | Animal123 |

O seed deve ser usado apenas em ambiente de demonstração. Os seis cães e fotos foram adaptados do protótipo da primeira entrega; as descrições e demais dados são fictícios.

## Roteiro para demonstração

1. Acesse o catálogo, filtre por porte e idade, teste uma busca sem resultados e limpe os filtros.
2. Abra a ficha de Thor, entre como adotante, preencha a anamnese, aceite o termo e envie. Repita para verificar o bloqueio de duplicidade.
3. Saia e entre como voluntário. Abra a solicitação e agende entrevista com data futura e link. Confira a notificação na conta do adotante.
4. Volte ao painel e aprove a adoção. Confira a retirada do pet do catálogo e o termo disponível na conta do adotante. Para testar rejeição, use outro pet e informe justificativa.
5. Como adotante, apadrinhe Mel. Marque simular recusa, tente novamente sem marcar e confira o comprovante demonstrativo. Agende uma visita. Confira a reserva no painel da equipe.
6. Como voluntário, cadastre um pet com uma ou mais fotos e verifique o catálogo.

## Limites do MVP

- O gateway financeiro é simulado; não há cobrança real nem recorrência automática. Pix e cartão são opções de demonstração sem coleta de dados financeiros.
- Notificações são internas, não há envio de e-mail real. Entrevistas utilizam links informados pela equipe.
- O termo é um arquivo TXT gerado pelo servidor, não um documento jurídico oficial.
- O SQL original foi preservado. Sessões ficam em memória e fotos enviadas ficam no disco local. Não usar este MVP com dados pessoais reais ou em produção sem melhorias de segurança e infraestrutura.
- O backlog principal tem oito histórias; gestão de permissões de voluntários, cancelamentos e edição avançada não fazem parte dos fluxos principais implementados.

## GitHub

Crie um repositório vazio e envie o código (não envie `.env` nem `node_modules`).

```sh
git init
git add .
git commit -m "MVP ONG Animal"
git branch -M main
git remote add origin URL_DO_REPOSITORIO
git push -u origin main
```

O link do repositório é o que deve ser encaminhado à pessoa responsável pelo relatório. Para disponibilizar o sistema online, é necessário um servidor Node.js e PostgreSQL; hospedagem estática sozinha não funciona.
