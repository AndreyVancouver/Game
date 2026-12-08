// Проект Apps Script №1. Публичная форма; ключи только в Script Properties.
function doGet(){return HtmlService.createHtmlOutputFromFile('Index').setTitle('GameCup — запись');}
function doPost(e){
  try{return json_(register(JSON.parse(e.postData.contents)));}
  catch(err){return json_({ok:false,error:'Некорректный JSON'});}
}
function json_(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
function prop_(key){const value=PropertiesService.getScriptProperties().getProperty(key);if(!value)throw Error('Missing configuration: '+key);return value;}
function validate_(d){
  if(!d||typeof d!=='object')throw Error('Некорректные данные');
  function field(key,max,required){if(typeof d[key]!=='string')throw Error('Поле '+key+' некорректно');const v=d[key].trim();if(v.length>max||(required&&!v))throw Error('Проверьте поле '+key);return v;}
  const nick=field('nick',60,true),email=field('email',120,true).toLowerCase(),game=field('game',40,true),comment=field('comment',400,false),requestId=field('requestId',36,true);
  if(!/^[^\s@]+@example\.(com|org|net)$/.test(email))throw Error('Используйте тестовый email на example.com, example.org или example.net');
  if(!['Counter-Strike 2','Dota 2','Rocket League'].includes(game))throw Error('Выберите дисциплину');
  if(typeof d.experience!=='string'||!/^\d{1,5}$/.test(d.experience)||Number(d.experience)>20000)throw Error('Опыт: целое число от 0 до 20000');
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(requestId))throw Error('Некорректный идентификатор запроса');
  return {nick,email,game,experience:Number(d.experience),comment,requestId};
}
// Защита таблицы от формул из пользовательского ввода.
function safeCell_(v){return typeof v==='string'&&/^[=+\-@\t\r\n]/.test(v)?"'"+v:v;}
function sheet_(){
 const book=SpreadsheetApp.openById(prop_('SHEET_ID'));
 let s=book.getSheetByName('Registrations');
 if(!s){s=book.insertSheet('Registrations');s.appendRow(['ID','Время UTC','Ник','Email','Игра','Опыт','Комментарий','Request ID','Доставка','JSON']);s.setFrozenRows(1);}
 return s;
}
function register(raw){
 let data;try{data=validate_(raw);}catch(e){return {ok:false,error:e.message};}
 let event,row;
 const lock=LockService.getScriptLock();
 try{
  // Проверка конфигурации до записи.
  prop_('AGENT_URL');prop_('WEBHOOK_SECRET');
  lock.waitLock(10000);const s=sheet_();
  const last=s.getLastRow();
  if(last>1){
   const existing=s.getRange(2,8,last-1,1).createTextFinder(data.requestId).matchEntireCell(true).findNext();
   if(existing){row=existing.getRow();event=JSON.parse(s.getRange(row,10).getValue());if(s.getRange(row,9).getValue()==='sent')return {ok:true,id:event.id,delivered:true};}
  }
  if(!event){
   // Последовательные номера; удаление строк не предусмотрено основной частью.
   const id=last===1?1:Number(s.getRange(last,1).getValue())+1;
   event={type:'registration.created',id,time:new Date().toISOString(),total:last,fields:{nick:data.nick,email:data.email,game:data.game,experience:data.experience,comment:data.comment}};
   s.appendRow([id,event.time,safeCell_(data.nick),data.email,data.game,data.experience,safeCell_(data.comment),data.requestId,'pending',JSON.stringify(event)]);row=s.getLastRow();SpreadsheetApp.flush();
  }
 }catch(e){return {ok:false,error:'Не удалось сохранить. Проверьте конфигурацию или повторите.'};}
 finally{if(lock.hasLock())lock.releaseLock();}
 // Немедленный webhook после сохранения, без опроса агентом.
 const delivered=deliver_(event,row);
 return {ok:true,id:event.id,delivered};
}
function deliver_(event,row){
 try{
  const response=UrlFetchApp.fetch(prop_('AGENT_URL'),{method:'post',contentType:'application/json',payload:JSON.stringify({secret:prop_('WEBHOOK_SECRET'),event}),muteHttpExceptions:true});
  if(response.getResponseCode()!==200||JSON.parse(response.getContentText()).ok!==true)return false;
  sheet_().getRange(row,9).setValue('sent');return true;
 }catch(e){return false;}
}
// Запустить один раз из редактора: повторная доставка при временных ошибках.
function setupRetry_(){
 const triggers=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='retryPending_');
 if(!triggers.length)ScriptApp.newTrigger('retryPending_').timeBased().everyMinutes(1).create();
 sheet_();
}
function retryPending_(){
 const s=sheet_(),last=s.getLastRow();if(last<2)return;
 const rows=s.getRange(2,9,last-1,2).getValues();
 let attempted=0;for(let i=0;i<rows.length&&attempted<5;i++){if(rows[i][0]==='pending'){attempted++;try{deliver_(JSON.parse(rows[i][1]),i+2);}catch(e){/* оставить pending */}}}
}
