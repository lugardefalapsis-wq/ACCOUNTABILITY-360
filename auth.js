import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.89.0';
export const db=createClient('https://zgbozvqyvkluyersvbxn.supabase.co','sb_publishable_-NC0r2l1CcBf4gueI2Ki7w_h4_POzPx');
const check=({data,error})=>{if(error)throw error;return data};
export async function register(email,password,details){if(password.length<8)throw Error('Senha: mínimo de 8 caracteres');return check(await db.auth.signUp({email,password,options:{data:{request:details},emailRedirectTo:location.origin+location.pathname}}))}
export async function login(email,password){return check(await db.auth.signInWithPassword({email,password}))}
export async function reset(email){return check(await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname}))}
export async function changePassword(password){if(password.length<8)throw Error('Senha: mínimo de 8 caracteres');return check(await db.auth.updateUser({password}))}
export async function context(){const {user}=check(await db.auth.getUser());const manager=check(await db.rpc('manager_status'));const units=check(await db.from('units').select('*'));return {user,manager,units}}
export async function requestUnit(details){const {user}=check(await db.auth.getUser());return check(await db.from('units').insert({cnes:details.cnes,name:details.name,modality:details.modality,responsible:details.responsible,owner_id:user.id,status:'pending'}))}
export async function approve(cnes,status){if(!['approved','rejected','blocked'].includes(status))throw Error('Status inválido');return check(await db.from('units').update({status}).eq('cnes',cnes).select().single())}
export async function loadMonths(cnes){return check(await db.from('monthly_data').select('*').eq('cnes',cnes).order('month'))}
export async function saveMonth(cnes,month,payload){return check(await db.from('monthly_data').upsert({cnes,month,payload}).select().single())}
export async function logout(){return check(await db.auth.signOut())}
