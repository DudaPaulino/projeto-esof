const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const banco = require('./banco');
const app = express();
const pasta = path.join(__dirname, 'public', 'fotos');
fs.mkdirSync(pasta, { recursive: true });
const upload = multer({ storage: multer.diskStorage({ destination: pasta, filename: (req, file, cb) => cb(null, crypto.randomUUID() + ({'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'}[file.mimetype] || '.jpg')) }), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (req, file, cb) => cb(null, ['image/jpeg','image/png','image/webp'].includes(file.mimetype)) });
app.use(express.json());
app.use(session({ secret: process.env.SESSION_SECRET || crypto.randomUUID(), resave: false, saveUninitialized: false, cookie: { httpOnly: true, sameSite: 'lax' } }));
app.use(express.static(path.join(__dirname, 'public')));
const rota = fn => (req,res,next) => Promise.resolve(fn(req,res)).catch(next);
const erro = (mensagem, status = 400) => { throw Object.assign(new Error(mensagem), { status }); };
const consulta = async (sql, valores = [], db = banco) => (await db.query(sql,valores)).rows;
async function transacao(fn) {
    const db = await banco.connect();
    try { await db.query('BEGIN'); const resultado = await fn(db); await db.query('COMMIT'); return resultado; }
    catch(e) { await db.query('ROLLBACK'); throw e; }
    finally { db.release(); }
}
function usuario(req) { if (!req.session.usuario) erro('Entre na sua conta primeiro.',401); return req.session.usuario; }
function equipe(req) { const u = usuario(req); if (u.perfil === 'ADOTANTE') erro('Acesso restrito à equipe.',403); return u; }
const protegerEquipe = (req,res,next) => { try { equipe(req); next(); } catch(e) { next(e); } };
async function notificar(db,id,mensagem) { await db.query("INSERT INTO notificacao(id_usuario,mensagem,canal) VALUES($1,$2,'SISTEMA')",[id,mensagem]); }
async function avisarEquipe(db,mensagem) { await db.query("INSERT INTO notificacao(id_usuario,mensagem,canal) SELECT id_usuario,$1,'SISTEMA' FROM usuario WHERE perfil IN ('VOLUNTARIO','ADMIN')",[mensagem]); }
app.get('/api/sessao', (req,res) => res.json(req.session.usuario || null));
app.post('/api/cadastro', rota(async(req,res) => {
    const {nome,cpf,email,telefone,senha} = req.body;
    if (!nome?.trim() || !/^\d{11}$/.test(cpf || '') || !email?.includes('@') || !telefone?.trim() || !senha || senha.length < 6) erro('Confira os dados. A senha precisa ter pelo menos 6 caracteres.');
    const [u] = await consulta('INSERT INTO usuario(nome,cpf,email,telefone,senha_hash) VALUES($1,$2,$3,$4,$5) RETURNING id_usuario,nome,cpf,email,telefone,perfil',[nome,cpf,email.toLowerCase(),telefone,await bcrypt.hash(senha,10)]);
    req.session.usuario = u; res.json(u);
}));
app.post('/api/login', rota(async(req,res) => {
    const [u] = await consulta('SELECT * FROM usuario WHERE email=$1',[String(req.body.email).toLowerCase()]);
    if (!u || !await bcrypt.compare(req.body.senha || '',u.senha_hash)) erro('E-mail ou senha incorretos.',401);
    delete u.senha_hash; req.session.usuario = u; res.json(u);
}));
app.post('/api/sair',(req,res) => req.session.destroy(() => res.json({ok:true})));
app.get('/api/pets', rota(async(req,res) => {
    const lista = await consulta("SELECT p.*, ARRAY(SELECT url FROM foto_pet f WHERE f.id_pet=p.id_pet ORDER BY ordem) fotos FROM pet p WHERE status='DISPONIVEL' ORDER BY id_pet"); res.json(lista);
}));
app.post('/api/pets', protegerEquipe, upload.array('fotos',8), rota(async(req,res) => {
    const u = equipe(req), p = req.body;
    if (!p.nome?.trim() || !p.especie?.trim() || !p.descricao?.trim() || !req.files.length || p.idade === '') erro('Preencha todos os campos obrigatórios antes de salvar.');
    await transacao(async db => {
        const [pet] = await consulta('INSERT INTO pet(nome,especie,raca,porte,idade,sexo,vacinado,castrado,descricao,id_cadastrador) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id_pet',[p.nome,p.especie,p.raca,p.porte,p.idade,p.sexo,p.vacinado==='true',p.castrado==='true',p.descricao,u.id_usuario],db);
        for (const [i,f] of req.files.entries()) await db.query('INSERT INTO foto_pet(id_pet,url,ordem) VALUES($1,$2,$3)',[pet.id_pet,'/fotos/'+f.filename,i+1]);
    }); res.json({ok:true});
}));
app.post('/api/adocao', rota(async(req,res) => {
    const u = usuario(req), p = req.body;
    if (!p.aceite_termos || !p.experiencia_previa?.trim() || !p.motivacao?.trim()) erro('Preencha o formulário e aceite o termo.');
    await transacao(async db => {
        const [pet] = await consulta('SELECT * FROM pet WHERE id_pet=$1 FOR UPDATE',[p.id_pet],db);
        if (!pet || pet.status !== 'DISPONIVEL') erro('Pet indisponível.');
        if ((await consulta("SELECT 1 FROM solicitacao_adocao WHERE id_usuario=$1 AND id_pet=$2 AND status IN ('PENDENTE','EM_ENTREVISTA')",[u.id_usuario,p.id_pet],db)).length) erro('Você já possui uma solicitação em análise para este pet.');
        const [s] = await consulta('INSERT INTO solicitacao_adocao(id_usuario,id_pet,aceite_termos) VALUES($1,$2,true) RETURNING id_solicitacao',[u.id_usuario,p.id_pet],db);
        await db.query('INSERT INTO anamnese(id_solicitacao,tipo_moradia,possui_telas_protecao,moradores_concordam,horas_pet_sozinho,outros_animais,historico_veterinario,experiencia_previa,motivacao) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[s.id_solicitacao,p.tipo_moradia,p.possui_telas_protecao,p.moradores_concordam,p.horas_pet_sozinho,p.outros_animais,p.historico_veterinario,p.experiencia_previa,p.motivacao]);
        await avisarEquipe(db,`Nova solicitação de adoção de ${pet.nome}.`);
    }); res.json({ok:true});
}));
app.get('/api/painel', rota(async(req,res) => {
    equipe(req);
    const solicitacoes = await consulta('SELECT s.*,u.nome adotante,u.email,u.cpf,u.telefone,p.nome pet,a.* FROM solicitacao_adocao s JOIN usuario u ON u.id_usuario=s.id_usuario JOIN pet p ON p.id_pet=s.id_pet JOIN anamnese a ON a.id_solicitacao=s.id_solicitacao ORDER BY s.data_solicitacao DESC');
    const pets = await consulta('SELECT * FROM pet ORDER BY id_pet');
    const padrinhos = await consulta('SELECT a.*,u.nome usuario,p.nome pet FROM apadrinhamento a JOIN usuario u USING(id_usuario) JOIN pet p USING(id_pet) ORDER BY id_apadrinhamento DESC');
    const visitas = await consulta('SELECT v.*,g.data_hora,p.nome pet,u.nome usuario FROM visita v JOIN agenda_abrigo g USING(id_horario) JOIN apadrinhamento a USING(id_apadrinhamento) JOIN pet p USING(id_pet) JOIN usuario u ON u.id_usuario=a.id_usuario ORDER BY g.data_hora');
    res.json({solicitacoes,pets,padrinhos,visitas});
}));
app.post('/api/avaliar/:id', rota(async(req,res) => {
    const u = equipe(req), {decisao,justificativa,data_hora,link_reuniao} = req.body;
    if (!['APROVADO','REJEITADO','EM_ENTREVISTA'].includes(decisao)) erro('Decisão inválida.');
    if (decisao==='REJEITADO' && !justificativa?.trim()) erro('Informe a justificativa interna.');
    if (decisao==='EM_ENTREVISTA' && (!data_hora || !(new Date(data_hora)>new Date()) || !/^https?:\/\//i.test(link_reuniao || ''))) erro('Informe uma data futura e um link válido.');
    await transacao(async db => {
        const [s] = await consulta('SELECT * FROM solicitacao_adocao WHERE id_solicitacao=$1 FOR UPDATE',[req.params.id],db);
        if (!s || !['PENDENTE','EM_ENTREVISTA'].includes(s.status)) erro('Solicitação já finalizada ou inexistente.');
        const [pet] = await consulta('SELECT * FROM pet WHERE id_pet=$1 FOR UPDATE',[s.id_pet],db);
        if (pet.status==='ADOTADO') erro('Este pet já foi adotado.');
        await db.query('UPDATE solicitacao_adocao SET status=$1,id_avaliador=$2,justificativa_interna=$3,data_avaliacao=NOW() WHERE id_solicitacao=$4',[decisao,u.id_usuario,justificativa||null,s.id_solicitacao]);
        if (decisao==='APROVADO') {
            await db.query("UPDATE pet SET status='ADOTADO' WHERE id_pet=$1",[s.id_pet]);
            await db.query('INSERT INTO termo_responsabilidade(id_solicitacao,arquivo) VALUES($1,$2)',[s.id_solicitacao,`/api/termo/${s.id_solicitacao}`]);
            const outras = await consulta("UPDATE solicitacao_adocao SET status='REJEITADO',justificativa_interna='Pet adotado por outro candidato',id_avaliador=$2,data_avaliacao=NOW() WHERE id_pet=$1 AND status IN ('PENDENTE','EM_ENTREVISTA') RETURNING id_usuario",[s.id_pet,u.id_usuario],db);
            for (const outra of outras) await notificar(db,outra.id_usuario,`${pet.nome} foi adotado por outro candidato.`);
        }
        if (decisao==='EM_ENTREVISTA') await db.query('INSERT INTO entrevista(id_solicitacao,id_voluntario,data_hora,link_reuniao) VALUES($1,$2,$3,$4)',[s.id_solicitacao,u.id_usuario,data_hora,link_reuniao]);
        await notificar(db,s.id_usuario,decisao==='EM_ENTREVISTA' ? `Entrevista para ${pet.nome}: ${data_hora.replace('T',' ')}. Link: ${link_reuniao}` : `Solicitação de ${pet.nome}: ${decisao==='APROVADO'?'aprovada':'rejeitada'}.`);
    }); res.json({ok:true});
}));
app.get('/api/termo/:id', rota(async(req,res) => {
    const u=usuario(req); const [t]=await consulta('SELECT t.*,s.id_usuario,u.nome,p.nome pet FROM termo_responsabilidade t JOIN solicitacao_adocao s USING(id_solicitacao) JOIN usuario u ON u.id_usuario=s.id_usuario JOIN pet p USING(id_pet) WHERE t.id_solicitacao=$1',[req.params.id]);
    if (!t || (u.perfil==='ADOTANTE' && t.id_usuario!==u.id_usuario)) erro('Termo não encontrado.',404);
    res.attachment(`termo-${t.id_termo}.txt`).type('text/plain').send(`ONG Animal — Termo de responsabilidade (modelo acadêmico)\n\nAdotante: ${t.nome}\nAnimal: ${t.pet}\nDeclaro que assumo a responsabilidade pela alimentação, saúde, segurança e bem-estar do animal adotado.\n\nAssinatura: _______________________`);
}));
app.post('/api/apadrinhar', rota(async(req,res) => {
    const u=usuario(req), p=req.body, valor=Number(p.valor);
    if (!Number.isFinite(valor)||valor<=0||valor>99999999||!['PIX','CARTAO'].includes(p.meio)) erro('Informe um valor e meio de pagamento válidos.');
    const resultado=await transacao(async db => {
        const [pet]=await consulta("SELECT * FROM pet WHERE id_pet=$1 AND status='DISPONIVEL'",[p.id_pet],db); if(!pet) erro('Pet indisponível.');
        const recusado=p.simular_recusa===true;
        const [a]=await consulta('INSERT INTO apadrinhamento(id_usuario,id_pet,valor_mensal,status) VALUES($1,$2,$3,$4) RETURNING id_apadrinhamento',[u.id_usuario,p.id_pet,valor,recusado?'CANCELADO':'ATIVO'],db);
        const token=crypto.randomUUID();
        await db.query('INSERT INTO pagamento(id_apadrinhamento,valor,status,motivo_recusa,token,comprovante) VALUES($1,$2,$3,$4,$5,$6)',[a.id_apadrinhamento,valor,recusado?'RECUSADO':'APROVADO',recusado?'Recusa simulada':null,token,recusado?null:'DEMO-'+token]);
        if(!recusado) await notificar(db,u.id_usuario,`Apadrinhamento de ${pet.nome} confirmado (demonstração).`);
        return {recusado,comprovante:recusado?null:'DEMO-'+token};
    }); res.json(resultado);
}));
app.get('/api/agenda', rota(async(req,res) => { usuario(req); res.json(await consulta('SELECT * FROM agenda_abrigo WHERE disponivel=true AND data_hora>NOW() ORDER BY data_hora')); }));
app.post('/api/agenda', rota(async(req,res) => { equipe(req); if(!(new Date(req.body.data_hora)>new Date())) erro('Escolha uma data futura.'); await banco.query('INSERT INTO agenda_abrigo(data_hora) VALUES($1)',[req.body.data_hora]); res.json({ok:true}); }));
app.post('/api/visita', rota(async(req,res) => {
    const u=usuario(req),p=req.body;
    await transacao(async db => {
        const [a]=await consulta("SELECT * FROM apadrinhamento WHERE id_apadrinhamento=$1 AND id_usuario=$2 AND status='ATIVO'",[p.id_apadrinhamento,u.id_usuario],db); if(!a) erro('É necessário um apadrinhamento ativo.');
        const [h]=await consulta('UPDATE agenda_abrigo SET disponivel=false WHERE id_horario=$1 AND disponivel=true AND data_hora>NOW() RETURNING *',[p.id_horario],db); if(!h) erro('Horário indisponível.');
        await db.query('INSERT INTO visita(id_apadrinhamento,id_horario) VALUES($1,$2)',[a.id_apadrinhamento,h.id_horario]); await avisarEquipe(db,`Visita confirmada por ${u.nome}: ${h.data_hora.toLocaleString('pt-BR')}.`); await notificar(db,u.id_usuario,'Sua visita ao abrigo foi confirmada.');
    }); res.json({ok:true});
}));
app.get('/api/minha-conta', rota(async(req,res) => {
    const id=usuario(req).id_usuario;
    const solicitacoes=await consulta('SELECT s.id_solicitacao,s.status,s.data_solicitacao,p.nome pet,t.arquivo FROM solicitacao_adocao s JOIN pet p USING(id_pet) LEFT JOIN termo_responsabilidade t USING(id_solicitacao) WHERE s.id_usuario=$1',[id]);
    const padrinhos=await consulta("SELECT a.*,p.nome pet,(SELECT comprovante FROM pagamento WHERE id_apadrinhamento=a.id_apadrinhamento AND status='APROVADO' LIMIT 1) comprovante FROM apadrinhamento a JOIN pet p USING(id_pet) WHERE a.id_usuario=$1 AND a.status='ATIVO'",[id]);
    const visitas=await consulta('SELECT v.*,g.data_hora,p.nome pet FROM visita v JOIN agenda_abrigo g USING(id_horario) JOIN apadrinhamento a USING(id_apadrinhamento) JOIN pet p USING(id_pet) WHERE a.id_usuario=$1',[id]);
    const notificacoes=await consulta('SELECT * FROM notificacao WHERE id_usuario=$1 ORDER BY data_envio DESC',[id]); res.json({solicitacoes,padrinhos,visitas,notificacoes});
}));
app.post('/api/notificacao/:id', rota(async(req,res) => { await banco.query('UPDATE notificacao SET lida=true WHERE id_notificacao=$1 AND id_usuario=$2',[req.params.id,usuario(req).id_usuario]); res.json({ok:true}); }));
app.use((e,req,res,next) => { console.error(e.message); res.status(e.status || (['23505','23514','22P02'].includes(e.code)?400:500)).json({erro:e.status?e.message:e.code==='23505'?'Já existe um registro com esses dados.':['23514','22P02'].includes(e.code)?'Confira os campos informados.':'Não foi possível concluir a operação.'}); });
app.listen(process.env.PORT || 3000, () => console.log('ONG Animal: http://localhost:'+(process.env.PORT || 3000)));
