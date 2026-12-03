
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.89.0';

const db = createClient(
    'https://zgbozvqyvkluyersvbxn.supabase.co',
    'sb_publishable_-NC0r2l1CcBf4gueI2Ki7w_h4_POzPx'
);

const $ = id => document.getElementById(id);

const msg = t => {
    $('authMessage').textContent = t;
};

const check = r => {
    if (r.error) throw r.error;
    return r.data;
};

let mode = 'login';
let selected = null;
let revision = 0;
let saving = false;

document.body.classList.add('locked');

// LOGIN E CADASTRO

function setMode(m) {
    mode = m;

    $('requestFields').hidden = m !== 'register';

    $('submitLogin').textContent =
        m === 'register'
            ? 'Criar conta'
            : m === 'recovery'
                ? 'Salvar nova senha'
                : 'Entrar';

    $('email').required = m !== 'recovery';
    $('email').closest('label').hidden = m === 'recovery';
}

$('registerToggle').onclick = () => {
    setMode(mode === 'register' ? 'login' : 'register');
};

// RECUPERAÇÃO DE SENHA

$('resetPassword').onclick = async () => {
    try {
        if (!$('email').reportValidity()) return;

        check(await db.auth.resetPasswordForEmail(
            $('email').value,
            {
                redirectTo: location.origin + location.pathname
            }
        ));

        msg('Verifique seu e-mail.');

    } catch (e) {
        msg(e.message);
    }
};

// AUTENTICAÇÃO

$('loginForm').onsubmit = async e => {
    e.preventDefault();

    try {
        const email = $('email').value.trim();
        const password = $('password').value;

        if (password.length < 8) {
            throw Error('A senha deve possuir no mínimo oito caracteres.');
        }

        if (mode === 'recovery') {
            check(await db.auth.updateUser({ password }));
            setMode('login');
            await panel();
            return;
        }

        if (mode === 'register') {

            const details = {
                name: $('unitName').value.trim(),
                responsible: $('responsible').value.trim(),
                cnes: $('cnes').value.trim(),
                modality: $('modality').value.trim()
            };

            if (
                !/^\d{7}$/.test(details.cnes) ||
                !details.name ||
                !details.responsible ||
                !details.modality
            ) {
                throw Error('Preencha corretamente todos os dados da unidade.');
            }

            const r = check(await db.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        request: details
                    },
                    emailRedirectTo:
                        location.origin + location.pathname
                }
            }));

            if (!r.session) {
                msg(
                    'Confirme seu e-mail e entre no sistema. Sua solicitação será registrada automaticamente.'
                );
                return;
            }

        } else {
            check(await db.auth.signInWithPassword({
                email,
                password
            }));
        }

        await panel();

    } catch (e) {
        msg(e.message);
    }
};

// BOTÕES DO SISTEMA

function button(parent, label, fn) {
    const b = document.createElement('button');

    b.textContent = label;
    b.type = 'button';

    b.onclick = async () => {
        b.disabled = true;

        try {
            await fn();
        } catch (e) {
            msg(e.message);
        } finally {
            b.disabled = false;
        }
    };

    parent.append(b);
}

// STATUS DAS SOLICITAÇÕES

const requestStatus = {
    pending: 'Aguardando aprovação',
    approved: 'Aprovada',
    rejected: 'Rejeitada'
};

const unitStatus = {
    pending: 'Aguardando aprovação',
    approved: 'Ativa',
    rejected: 'Rejeitada',
    blocked: 'Bloqueada'
};

// NOVA SOLICITAÇÃO DE ACESSO PELO CNES

function requestForm(parent, user, units, directory) {

    const form = document.createElement('form');

    form.innerHTML = `
        <h3>Solicitar acesso à unidade</h3>

        <p>
            Informe os dados da unidade e aguarde
            a aprovação do Gestor Geral.
        </p>

        <label>CNES</label>
        <input
            name="cnes"
            placeholder="CNES com 7 dígitos"
            pattern="[0-9]{7}"
            inputmode="numeric"
            maxlength="7"
            required
        >

        <label>Nome oficial da unidade</label>
        <input
            name="unit_name"
            placeholder="Nome oficial da unidade"
            maxlength="250"
            required
        >

        <label>Modalidade</label>
        <input
            name="modality"
            placeholder="Ex.: CAPSad III ou CAPSi"
            maxlength="100"
            required
        >

        <label>Nome do responsável</label>
        <input
            name="responsible"
            placeholder="Nome completo"
            maxlength="250"
            required
        >

        <button type="submit">
            Enviar solicitação
        </button>
    `;

    const previous = user.user_metadata?.request || {};

    const initial = {
        cnes: previous.cnes,
        unit_name: previous.name,
        modality: previous.modality,
        responsible: previous.responsible
    };

    for (const [key, value] of Object.entries(initial)) {
        if (typeof value === 'string') {
            form.elements.namedItem(key).value = value;
        }
    }

    form.onsubmit = async e => {
        e.preventDefault();

        const submit = form.querySelector('button');
        submit.disabled = true;

        try {
            const data = Object.fromEntries(
                [...new FormData(form)].map(
                    ([key, value]) => [key, value.trim()]
                )
            );

            if (!/^\d{7}$/.test(data.cnes)) {
                throw Error('Informe um CNES válido com sete dígitos.');
            }

            if (
                !data.unit_name ||
                !data.modality ||
                !data.responsible
            ) {
                throw Error('Preencha todos os campos.');
            }

            if (
                units.some(
                    u => u.cnes === data.cnes &&
                    u.status === 'approved'
                )
            ) {
                throw Error('Você já possui acesso a esta unidade.');
            }

            const result = await db
                .from('unit_access_requests')
                .insert({
                    cnes: data.cnes,
                    unit_name: data.unit_name,
                    modality: data.modality,
                    responsible: data.responsible
                });

            if (result.error?.code === '23505') {
                throw Error(
                    'Já existe uma solicitação pendente para este CNES.'
                );
            }

            check(result);

            await panel();

            msg(
                'Solicitação enviada com sucesso. Aguarde a aprovação do Gestor Geral.'
            );

        } catch (e) {
            msg(e.message);
        } finally {
            submit.disabled = false;
        }
    };

    const choice = document.createElement('select');
    choice.setAttribute('aria-label','Selecionar unidade cadastrada');
    choice.add(new Option('Nova unidade — informar dados',''));
    for (const u of directory) choice.add(new Option(u.name+' · '+u.cnes,u.cnes));
    const label = document.createElement('label');
    label.textContent = 'Selecionar unidade cadastrada ou cadastrar nova';
    label.append(choice);
    form.prepend(label);
    function applyChoice() {
        const u = directory.find(x=>x.cnes===choice.value);
        for(const [key,value] of Object.entries({cnes:u?.cnes||'',unit_name:u?.name||'',modality:u?.modality||''})){
            const field=form.elements.namedItem(key);
            field.value=value;field.readOnly=!!u;
        }
    }
    choice.onchange=applyChoice;
    if(directory.some(u=>u.cnes===initial.cnes)){choice.value=initial.cnes;applyChoice();}
    parent.append(form);
}

// LISTAGEM DAS SOLICITAÇÕES

function showRequests(parent, requests, manager) {

    const title = document.createElement('h3');

    title.textContent = manager
        ? 'Solicitações de acesso recebidas'
        : 'Minhas solicitações de acesso';

    parent.append(title);

    if (!requests.length) {
        const empty = document.createElement('p');

        empty.textContent = 'Nenhuma solicitação registrada.';

        parent.append(empty);
        return;
    }

    for (const request of requests) {

        const item = document.createElement('article');

        const name = document.createElement('h4');
        name.textContent = request.unit_name;

        const cnes = document.createElement('p');
        cnes.textContent = 'CNES: ' + request.cnes;

        const modality = document.createElement('p');
        modality.textContent = 'Modalidade: ' + request.modality;

        const responsible = document.createElement('p');
        responsible.textContent =
            'Responsável: ' + request.responsible;

        const status = document.createElement('p');
        status.textContent =
            'Situação: ' +
            (requestStatus[request.status] || request.status);

        const date = document.createElement('p');
        date.textContent =
            'Solicitação: ' +
            new Date(request.created_at).toLocaleString('pt-BR');

        item.append(
            name,
            cnes,
            modality,
            responsible,
            status,
            date
        );

        if (manager && request.status === 'pending') {
            for (const [approve,label] of [[true,'Aprovar acesso'],[false,'Rejeitar acesso']]) {
                button(item,label,async()=>{
                    if(!confirm(label+' de '+request.responsible+'?'))return;
                    check(await db.rpc('decide_unit_request',{p_id:request.id,p_approve:approve}));
                    await panel();
                    msg(approve?'Acesso aprovado.':'Solicitação rejeitada.');
                });
            }
        }
        parent.append(item);
    }
}


// CENTRAL DE GESTÃO
function renderManager(p, units, requests, members) {
    const style=document.createElement('style');
    style.textContent='#unitPanel.manager-center{width:100%;text-align:left} #gate:has(.manager-center)>article{width:min(1000px,96vw);max-width:1000px;max-height:94dvh;overflow:auto} .mc-tabs,.mc-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0} .mc-tabs button,.mc-actions button{width:auto;flex:1 1 130px;margin:0} .mc-tabs button[aria-pressed="false"]{background:#e4eee8;color:#24583e} .mc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px} .mc-card{border:1px solid #7a9e8666;border-radius:14px;padding:16px;min-width:0;overflow-wrap:anywhere} .mc-card h3{margin:0 0 8px} .mc-card p{margin:6px 0} .mc-stat{font-size:28px;font-weight:700} .mc-search{width:100%;box-sizing:border-box;margin:12px 0}';
    p.classList.add('manager-center');p.append(style);
    const el=(tag,t,cls)=>{const x=document.createElement(tag);if(t!==undefined)x.textContent=t;if(cls)x.className=cls;return x};
    p.append(el('h2','Central de Gestão Multiunidades'));
    const stats=el('div',undefined,'mc-grid');
    for(const [label,n] of [['Unidades cadastradas',units.length],['Solicitações pendentes',requests.filter(r=>r.status==='pending').length],['Profissionais autorizados',members.filter(m=>m.active).length]]){const c=el('div',undefined,'mc-card');c.append(el('div',String(n),'mc-stat'),el('div',label));stats.append(c)}p.append(stats);
    const tabs=el('div',undefined,'mc-tabs'), content=el('div');p.append(tabs,content);
    let current='units';
    const options=[['units','Unidades'],['requests','Solicitações'],['members','Profissionais'],['audit','Auditoria']];
    function draw(){
        content.replaceChildren();
        for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.tab===current));
        if(current==='requests'){showRequests(content,requests,true);return;}if(current==='audit'){const heading=el('h3','Histórico administrativo');content.append(heading);const status=el('p','Carregando histórico...');content.append(status);let offset=0;const labels={approval:'Aprovação',rejection:'Rejeição',block:'Bloqueio',unblock:'Desbloqueio',replacement:'Substituição'};const more=el('button','Carregar mais');async function load(){more.disabled=true;try{const rows=check(await db.from('admin_audit').select('*').order('id',{ascending:false}).range(offset,offset+49));if(current!=='audit'||!status.isConnected)return;status.textContent=offset+rows.length?'Registros administrativos — somente leitura':'Nenhuma operação registrada.';for(const a of rows){const c=el('div',undefined,'mc-card');c.append(el('h3',labels[a.action]||a.action),el('p',new Date(a.occurred_at).toLocaleString('pt-BR')),el('p','CNES '+a.cnes+' · '+(a.details.unit||units.find(u=>u.cnes===a.cnes)?.name||'')),el('p','Profissional: '+(a.details.professional||a.subject_id)),el('p','Gestor: '+(a.actor_id||'Operação interna')));if(a.details.previous_professional)c.append(el('p','Substituiu: '+a.details.previous_professional));content.insertBefore(c,more);}offset+=rows.length;more.hidden=rows.length<50;}catch(e){status.textContent=e.message;}finally{more.disabled=false;}}more.onclick=load;content.append(more);load();return;}
        const search=el('input',undefined,'mc-search');search.placeholder='Buscar unidade ou CNES';search.setAttribute('aria-label','Buscar unidade ou CNES');content.append(search);
        const grid=el('div',undefined,'mc-grid');content.append(grid);
        function list(){grid.replaceChildren();const q=search.value.trim().toLocaleLowerCase('pt-BR');for(const u of units.filter(u=>(u.name+' '+u.cnes).toLocaleLowerCase('pt-BR').includes(q))){
            const c=el('div',undefined,'mc-card');const active=members.filter(m=>m.cnes===u.cnes&&m.active);
            c.append(el('h3',u.name),el('p','CNES '+u.cnes+' · '+u.modality),el('p',(unitStatus[u.status]||u.status)+' · '+active.length+'/3 vagas ocupadas'));
            if(current==='units'){const actions=el('div',undefined,'mc-actions');button(actions,'Acessar unidade',()=>openUnit(u));button(actions,'Ver profissionais',()=>{current='members';draw()});c.append(actions);const details=el('details');details.append(el('summary','Gerenciar situação da unidade'));for(const [status,label] of [['approved','Ativar unidade'],['blocked','Bloquear unidade']])button(details,label,async()=>{if(!confirm(label+'?'))return;check(await db.from('units').update({status}).eq('cnes',u.cnes).select().single());await panel()});c.append(details);}
            else {
for(let slot=1;slot<=3;slot++){const m=active.find(x=>x.slot===slot);c.append(el('p',(slot===1?'Principal':'Profissional '+slot)+': '+(m?m.full_name:'Vaga disponível')));
if(m)button(c,'Bloquear '+m.full_name,async()=>{if(!confirm('Bloquear somente '+m.full_name+' e liberar sua vaga?'))return;check(await db.rpc('set_unit_member_active',{p_cnes:u.cnes,p_user:m.user_id,p_active:false}));await panel();msg('Profissional bloqueado. Vaga liberada.');});}
const inactive=members.filter(m=>m.cnes===u.cnes&&!m.active);
if(inactive.length){c.append(el('h4','Profissionais bloqueados'));for(const m of inactive){c.append(el('p',m.full_name+' · Bloqueado'));button(c,'Desbloquear '+m.full_name,async()=>{if(!confirm('Desbloquear '+m.full_name+'?'))return;check(await db.rpc('set_unit_member_active',{p_cnes:u.cnes,p_user:m.user_id,p_active:true}));await panel();msg('Profissional desbloqueado.');});}}
c.append(el('p','Para substituir um profissional, bloqueie o acesso anterior e aprove a solicitação do novo profissional na aba Solicitações.'));
}
            grid.append(c);
        }if(!grid.children.length)grid.append(el('p','Nenhuma unidade encontrada.'));}
        search.oninput=list;list();
        if(current==='units'){const d=el('details');d.append(el('summary','Cadastrar nova unidade'));const f=el('form');f.innerHTML='<input name="name" placeholder="Nome oficial" required><input name="cnes" placeholder="CNES" pattern="[0-9]{7}" maxlength="7" required><input name="modality" placeholder="Modalidade" required><input name="responsible" placeholder="Responsável" required><button>Cadastrar unidade</button>';f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;try{const data=Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,v.trim()]));if(!Object.values(data).every(Boolean)||!/^\d{7}$/.test(data.cnes))throw Error('Preencha todos os campos.');check(await db.from('units').insert({...data,owner_id:null,status:'approved'}));await panel()}catch(e){msg(e.message)}finally{b.disabled=false}};d.append(f);content.append(d);}
    }
    for(const [id,label] of options){button(tabs,label,()=>{current=id;draw()});tabs.lastElementChild.dataset.tab=id;}
    draw();button(p,'Sair',async()=>{check(await db.auth.signOut());location.reload()});
}

// PAINEL MULTIUNIDADES

async function panel() {

    if (saving) {
        throw Error('Aguarde a gravação.');
    }

    selected = null;
    base = undefined;

    main.replaceChildren();

    document.body.classList.add('locked');
    $('gate').hidden = false;

    const { user } = check(await db.auth.getUser());

    const manager = check(
        await db.rpc('manager_status')
    );

    const units = check(
        await db.from('units').select('*')
    );

    let requests = check(
        await db
            .from('unit_access_requests')
            .select('*')
            .order('created_at', {
                ascending: false
            })
    );

    // Enviar a solicitação inicial após confirmação do e-mail.
    const draft = user.user_metadata?.request;
    if (!manager && draft && /^\d{7}$/.test(draft.cnes || '') &&
        [draft.name, draft.modality, draft.responsible].every(v => typeof v === 'string' && v.trim()) &&
        !units.some(u => u.cnes === draft.cnes) &&
        !requests.some(r => r.cnes === draft.cnes)) {
        const result = await db.from('unit_access_requests').insert({
            cnes: draft.cnes, unit_name: draft.name.trim(),
            modality: draft.modality.trim(), responsible: draft.responsible.trim()
        });
        if (result.error && result.error.code !== '23505') throw result.error;
        requests = check(await db.from('unit_access_requests').select('*').order('created_at', {ascending:false}));
    }

    $('loginForm').hidden = true;
    $('registerToggle').hidden = true;
    $('resetPassword').hidden = true;

    const p = $('unitPanel');

    p.replaceChildren();
    p.classList.remove('manager-center');

    msg(
        manager
            ? 'Gestor Geral'
            : 'Responsável pela unidade'
    );

    if (manager) {
        const members = check(await db.from('unit_members').select('cnes,user_id,slot,full_name,active').order('slot'));
        renderManager(p, units, requests, members);
        return;
    }

    const heading = document.createElement('h2');

    heading.textContent = manager
        ? 'Gestão de unidades'
        : 'Minhas unidades';

    p.append(heading);

    // UNIDADES CADASTRADAS

    for (const u of units) {

        const item = document.createElement('article');

        const h = document.createElement('h3');

        h.textContent = u.name;

        const info = document.createElement('p');

        info.textContent =
            'CNES: ' + u.cnes +
            ' · ' + u.modality +
            ' · ' + (unitStatus[u.status] || u.status);

        const responsible = document.createElement('p');

        responsible.textContent =
            'Responsável: ' +
            (u.responsible || 'Não informado');

        item.append(h, info, responsible);

        if (manager || u.status === 'approved') {
            button(
                item,
                'Abrir unidade',
                () => openUnit(u)
            );
        }

        if (manager) {

            const actions = [
                ['approved', 'Aprovar / desbloquear'],
                ['rejected', 'Rejeitar'],
                ['blocked', 'Bloquear']
            ];

            for (const [status, label] of actions) {

                button(item, label, async () => {

                    if (!confirm(
                        'Confirma a alteração da situação da unidade?'
                    )) return;

                    check(
                        await db
                            .from('units')
                            .update({ status })
                            .eq('cnes', u.cnes)
                            .select()
                            .single()
                    );

                    await panel();
                });
            }
        }

        p.append(item);
    }

    // SOLICITAÇÕES DE ACESSO

    showRequests(p, requests, manager);

    // FORMULÁRIO DO RESPONSÁVEL

    if (!manager && !requests.some(r => r.status === 'pending')) {
        const directory = check(await db.from('unit_directory').select('cnes,name,modality').order('name'));
        requestForm(p, user, units, directory);
    } else if (!manager) {
        const notice = document.createElement('p');
        notice.textContent = 'Sua solicitação está aguardando avaliação do Gestor Geral. Nenhum acesso será liberado antes da aprovação.';
        p.append(notice);
    }

    // CADASTRO INSTITUCIONAL PELO GESTOR

    if (manager) {

        const f = document.createElement('form');

        f.innerHTML = `
            <h3>Cadastrar unidade</h3>

            <input
                name="name"
                placeholder="Nome oficial"
                required
            >

            <input
                name="cnes"
                placeholder="CNES"
                pattern="[0-9]{7}"
                maxlength="7"
                inputmode="numeric"
                required
            >

            <input
                name="modality"
                placeholder="Modalidade"
                required
            >

            <input
                name="responsible"
                placeholder="Responsável"
                required
            >

            <button type="submit">
                Cadastrar unidade
            </button>
        `;

        f.onsubmit = async e => {
            e.preventDefault();

            const submit = f.querySelector('button');
            submit.disabled = true;

            try {

                const data = Object.fromEntries(
                    [...new FormData(f)].map(
                        ([key, value]) => [key, value.trim()]
                    )
                );

                if (
                    !/^\d{7}$/.test(data.cnes) ||
                    !data.name ||
                    !data.modality ||
                    !data.responsible
                ) {
                    throw Error('Preencha corretamente todos os campos.');
                }

                const result = await db
                    .from('units')
                    .insert({
                        ...data,
                        owner_id: null,
                        status: 'approved'
                    });

                if (result.error?.code === '23505') {
                    throw Error('Este CNES já está cadastrado.');
                }

                check(result);

                await panel();

                msg('Unidade cadastrada com sucesso.');

            } catch (e) {
                msg(e.message);
            } finally {
                submit.disabled = false;
            }
        };

        p.append(f);
    }

    button(p, 'Sair', async () => {
        check(await db.auth.signOut());
        location.reload();
    });
}

// ABRIR UNIDADE

async function openUnit(u) {

    if (saving) {
        throw Error('Aguarde a gravação.');
    }

    const allowed = check(await db.from('units').select('cnes,status').eq('cnes',u.cnes).maybeSingle());
    const manager = check(await db.rpc('manager_status'));
    if (!allowed || (!manager && allowed.status !== 'approved')) throw Error('Acesso não autorizado.');
    const row = check(
        await db
            .from('workspaces')
            .select('*')
            .eq('cnes', u.cnes)
            .maybeSingle()
    );

    selected = u.cnes;
    revision = row?.revision || 0;

    base = row?.payload || {
        official: {},
        scores: {},
        tables: [],
        local: {},
        targets: {},
        plans: []
    };

    document.querySelector(
        '.institution strong'
    ).textContent = u.name;

    document.querySelector(
        '.institution small'
    ).textContent =
        u.modality + ' · CNES ' + u.cnes;

    $('gate').hidden = true;

    document.body.classList.remove('locked');

    show('dash');
}

// GRAVAÇÃO SEGURA DOS INDICADORES

window.cloudSave = async function(value) {

    if (!selected || saving) {
        throw Error('Gravação indisponível.');
    }

    saving = true;

    const currentUnit = selected;
    const currentRevision = revision;

    try {

        const snapshot = JSON.parse(
            JSON.stringify(value)
        );

        const result = currentRevision

            ? await db
                .from('workspaces')
                .update({
                    payload: snapshot,
                    revision: currentRevision + 1
                })
                .eq('cnes', currentUnit)
                .eq('revision', currentRevision)
                .select()
                .single()

            : await db
                .from('workspaces')
                .insert({
                    cnes: currentUnit,
                    payload: snapshot
                })
                .select()
                .single();

        const saved = check(result);

        if (selected === currentUnit) {
            revision = saved.revision;
        }

    } catch (e) {

        alert(
            'Falha ao gravar. Reabra a unidade para atualizar os dados antes de tentar novamente.'
        );

        throw e;

    } finally {
        saving = false;
    }
};

// Revalidar autorização de sessões abertas.
let validating=false;
async function validateOpenUnit(){
    if(!selected||saving||validating)return;
    validating=true;
    const cnes=selected;
    try{
        const u=check(await db.from('units').select('cnes,status').eq('cnes',cnes).maybeSingle());
        const manager=check(await db.rpc('manager_status'));
        if(selected===cnes&&(!u||(!manager&&u.status!=='approved'))){await panel();msg('Acesso à unidade revogado.');}
    }catch(e){
        if(selected===cnes&&!saving){selected=null;base=undefined;main.replaceChildren();document.body.classList.add('locked');$('gate').hidden=false;msg('Não foi possível validar o acesso. Reabra o sistema.');}
    }finally{validating=false;}
}
setInterval(validateOpenUnit,15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)validateOpenUnit()});

// TROCA DE UNIDADE

const side = document.querySelector('.sidefoot');

button(
    side,
    'Trocar unidade / sair',
    panel
);

// CONTROLE DE SESSÃO

db.auth.onAuthStateChange(event => {

    if (event === 'PASSWORD_RECOVERY') {

        setMode('recovery');

        $('loginForm').hidden = false;
        $('gate').hidden = false;

        $('unitPanel').replaceChildren();

        document.body.classList.add('locked');
    }

    if (event === 'SIGNED_OUT') {

        selected = null;
        revision = 0;
        base = undefined;

        main.replaceChildren();

        document.body.classList.add('locked');

        $('gate').hidden = false;
        $('loginForm').hidden = false;
        $('registerToggle').hidden = false;
        $('resetPassword').hidden = false;

        $('unitPanel').replaceChildren();

        setMode('login');
    }
});

// INICIALIZAÇÃO

const session = await db.auth.getSession();

if (session.data.session && mode !== 'recovery') {

    try {
        await panel();
    } catch (e) {
        msg(e.message);
    }
}

// SERVICE WORKER

if ('serviceWorker' in navigator) {
    navigator.serviceWorker
        .register('./sw.js')
        .catch(() => {});
}
