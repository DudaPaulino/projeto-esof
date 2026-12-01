const banco = require('./banco');
const bcrypt = require('bcryptjs');
async function iniciar() {
    const db = await banco.connect();
    try {
        await db.query('BEGIN');
        const senha = await bcrypt.hash('Animal123',10);
        for (const u of [['Maria','00000000001','voluntario@ong.local','VOLUNTARIO'],['Ana Souza','00000000002','adotante@ong.local','ADOTANTE'],['Administrador','00000000003','admin@ong.local','ADMIN']]) {
            await db.query('INSERT INTO usuario(nome,cpf,email,telefone,senha_hash,perfil) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(email) DO NOTHING',[u[0],u[1],u[2],'(34) 99999-0000',senha,u[3]]);
        }
        const {rows:[u]} = await db.query("SELECT id_usuario FROM usuario WHERE email='voluntario@ong.local'");
        const animais = [['Thor','MEDIO',2,'M','Carinhoso e brincalhão, adora passear.'],['Mel','PEQUENO',1,'F','Dócil e companheira, gosta de carinho.'],['Luna','MEDIO',3,'F','Tranquila e cheia de energia para passeios.'],['Bidu','PEQUENO',4,'M','Esperto e muito amigo das pessoas.'],['Mia','MEDIO',1,'F','Curiosa e brincalhona, espera uma família.'],['Rex','GRANDE',5,'M','Calmo, sociável e muito companheiro.']];
        for(const a of animais) {
            const existe=await db.query('SELECT id_pet FROM pet WHERE nome=$1 AND id_cadastrador=$2',[a[0],u.id_usuario]);
            if(existe.rowCount)continue;
            const {rows:[p]}=await db.query("INSERT INTO pet(nome,especie,raca,porte,idade,sexo,vacinado,castrado,descricao,id_cadastrador) VALUES($1,'Cão','SRD',$2,$3,$4,true,true,$5,$6) RETURNING id_pet",[...a,u.id_usuario]);
            await db.query('INSERT INTO foto_pet(id_pet,url) VALUES($1,$2)',[p.id_pet,'/fotos/'+a[0].toLowerCase()+'.jpg']);
        }
        await db.query("INSERT INTO agenda_abrigo(data_hora) SELECT CURRENT_DATE + n * INTERVAL '1 day' + INTERVAL '10 hours' FROM generate_series(1,5) n ON CONFLICT DO NOTHING");
        await db.query('COMMIT'); console.log('Dados de demonstração cadastrados.');
    } catch(e) { await db.query('ROLLBACK'); console.error(e.message); process.exitCode=1; }
    finally { db.release(); await banco.end(); }
}
iniciar();
