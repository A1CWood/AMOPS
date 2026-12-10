(() => {
'use strict';
const basic=document.querySelector('.formcontainer');
const panel=document.querySelector('#advanced');
const form=panel.querySelector('form');
const groups=panel.querySelector('#groups');
const results=panel.querySelector('#results');
const status=panel.querySelector('#message');
const generate=panel.querySelector('#generate');
const add=(parent,tag,value,cls)=>{
    const el=document.createElement(tag);
    if(value) el.textContent=value;
    if(cls) el.className=cls;
    parent.append(el);
    return el;
};
function button(parent,label,action){
    const b=add(parent,'button',label);
    b.type='button';
    b.onclick=action;
    return b;
}
function field(parent,label,tag='input'){
    const wrapper=add(parent,'label',label);
    const input=add(wrapper,tag);
    input.setAttribute('aria-label',label);
    return input;
}
function choice(parent,label,items){
    const el=field(parent,label,'select');
    items.forEach(item=>el.add(new Option(item,item)));
    return el;
}
function refresh(){
    for(const row of groups.querySelectorAll('.flight')){
        const hint=row.querySelector('.hint');
        const name=row.querySelector('.call').value.trim().toUpperCase();
        const qty=Number(row.querySelector('.qty').value);
        const parts=/^([A-Z][A-Z0-9]*?)(\d+)$/.exec(name);
        hint.textContent=parts && qty>1 ? name+'–'+parts[1]+String(Number(parts[2])+qty-1).padStart(parts[2].length,'0') : name;
    }
    const total=[...groups.querySelectorAll('.qty')].reduce((n,q)=>n+Number(q.value),0);
    generate.textContent='Generate '+total+' plan'+(total===1?'':'s');
    status.textContent=total>16?'Reduce the batch to 16 aircraft or fewer.':'';
    results.replaceChildren();
    panel.querySelector('#addRoute').disabled=groups.children.length>=4;
}
const typePattern=/^[A-Z0-9]+\/[A-Z0-9]+$/;
function parse(text){
    // Match only the header. Capture separators so the pasted layout survives.
    const match=/^(\s*)([A-Z]{3})\d{7}(\s+FP\s+)\S+(\s+)\S+(?:(\s+)([0-7]{4}))?(\s+)(\d{3})(\s+\S+\s+P)\d{4}(\s+[\s\S]+)$/i.exec(text);
    if(!match) throw Error('Check the pasted header. Expected an airfield filing index, FP, callsign, type/suffix, optional squawk, three-digit speed, departure field and P-time.');
    return match;
}
function flight(group,previous){
    const first=group.querySelector('.flight');
    const row=add(group.querySelector('.flights'),'div','','flight');
    const call=field(row,'Lead callsign');
    call.className='call'; call.placeholder='TEST11'; call.required=true;
    const qty=choice(row,'Qty',['1','2','3','4']); qty.className='qty';
    qty.value=previous?.querySelector('.qty').value||'4';
    const dep=field(row,'Departure Z'); dep.className='dep'; dep.placeholder='HHMM'; dep.required=true;
    dep.value=first?.querySelector('.dep').value||''; dep.inputMode='numeric';
    const aircraft=add(row,'div','','aircraft');
    const type=choice(aircraft,'Aircraft',['F35/I','F16/I','Other']);
    type.className='type';
    type.value=first?.querySelector('.type').value||'F35/I';
    const custom=field(aircraft,'Type/suffix');
    custom.className='custom';
    custom.placeholder='TYPE/SUFFIX';
    custom.value=type.value==='Other'?first.querySelector('.custom').value:'';
    custom.parentElement.hidden=type.value!=='Other';
    type.onchange=()=>{
        custom.parentElement.hidden=type.value!=='Other';
        if(type.value==='Other')custom.focus();
    };
    const sq=field(row,'Squawk'); sq.className='sq'; sq.placeholder='Optional'; sq.inputMode='numeric';
    button(row,'Remove',()=>{if(group.querySelectorAll('.flight').length===1){status.textContent='Each route needs one flight.';return;}row.remove();refresh();});
    add(row,'small','','hint');
    refresh();return row;
}
let sequence=0;
function route(){
    if(groups.children.length>=4)return;
    const group=add(groups,'section','','route');
    const title='Route '+(++sequence);
    group.dataset.title=title;
    const header=add(group,'div','','bar');
    add(header,'h3',title);
    button(header,'Remove route',()=>{if(groups.children.length===1){status.textContent='Keep one route in the batch.';return;}group.remove();refresh();});
    const details=add(group,'details');details.open=true;
    const summary=add(details,'summary','Route template');
    const tpl=field(details,'Paste stereo route','textarea');tpl.rows=3;tpl.className='template';
    tpl.onblur=()=>{try{let m=parse(tpl.value);summary.textContent='Edit template · '+m[2].toUpperCase()+' · '+m[8]+' speed';details.open=false;}catch{summary.textContent='Route template';}};
    add(group,'div','','flights');flight(group);
    button(group,'+ Flight',()=>flight(group,group.querySelector('.flight:last-child')).querySelector('.call').focus());
    refresh();return group;
}
function plans(){
    const stamp=new Date().toISOString().slice(11,16).replace(':','');
    const batch=[],calls=new Set();
    for(const group of groups.children){
        let header;
        try{header=parse(group.querySelector('.template').value);}catch(e){group.querySelector('details').open=true;group.querySelector('.template').focus();throw Error(group.dataset.title+' — '+e.message);}
        const [,lead,station,fp,gap,sqGap,,speedGap,speed,depGap,tail]=header;
        for(const [idx,row] of [...group.querySelectorAll('.flight')].entries()){
            const val=cls=>row.querySelector('.'+cls).value.trim().toUpperCase();
            const qty=Number(val('qty')), name=val('call'), parts=/^([A-Z][A-Z0-9]*?)(\d+)$/.exec(name);
            const time=val('dep'), code=val('sq'), type=val('type')==='OTHER'?val('custom'):val('type');
            const fail=msg=>{throw Error(group.dataset.title+', flight '+(idx+1)+' — '+msg);};
            if(!/^[A-Z][A-Z0-9]*$/.test(name)||(!parts&&qty>1))fail('Enter a lead callsign with a numeric suffix for a multi-aircraft flight.');
            if(!/^(?:[01]\d|2[0-3])[0-5]\d$/.test(time))fail('Enter departure as four-digit Zulu time.');
            if(!typePattern.test(type))fail('Enter aircraft type and slash suffix.');
            if(code&&(!/^[0-7]{4}$/.test(code)||parseInt(code,8)+qty-1>4095))fail('The squawk sequence must fit within 0000–7777 using digits 0–7.');
            for(let i=0;i<qty;i++){
                if(batch.length===16)fail('The maximum batch is 16 aircraft.');
                const call=i===0?name:parts[1]+String(Number(parts[2])+i).padStart(parts[2].length,'0');
                if(calls.has(call))fail('Duplicate callsign '+call+'.');
                calls.add(call);
                const squawk=code?(parseInt(code,8)+i).toString(8).padStart(4,'0'):'';
                const id=station.toUpperCase()+stamp+String(batch.length+1).padStart(3,'0');
                batch.push({call,id,text:lead+id+fp+call+gap+type+(squawk?(sqGap||' ')+squawk:'')+speedGap+speed+depGap+time+tail});
            }
        }
    }
    return batch;
}
function review(batch){
    results.replaceChildren();
    const bar=add(results,'div','','bar reviewbar'), count=add(bar,'strong'), copied=new Set(),buttons=[];
    const next=button(bar,'Copy next',()=>copy(batch.findIndex((_,i)=>!copied.has(i))));
    function update(){
        const i=batch.findIndex((_,i)=>!copied.has(i));
        count.textContent=copied.size+' of '+batch.length+' copied';
        next.textContent=i<0?'All copied':'Copy next · '+batch[i].call;next.disabled=i<0;
    }
    async function copy(i){
        try{
            if(!navigator.clipboard?.writeText)throw Error();
            await navigator.clipboard.writeText(batch[i].text);
            copied.add(i);buttons[i].textContent='Copied · Copy again';update();
        }catch{
            const d=buttons[i].closest('.result').querySelector('details');d.open=true;
            const range=document.createRange();range.selectNodeContents(d.querySelector('pre'));
            const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
            status.textContent='Clipboard access unavailable. The plan text is selected for manual copy.';
        }
    }
    batch.forEach((p,i)=>{
        const line=add(results,'div','','result'), d=add(line,'details');
        add(d,'summary',p.call+' · '+p.id);add(d,'pre',p.text);
        buttons.push(button(line,'Copy',()=>copy(i)));
    });
    update();bar.scrollIntoView({block:'nearest'});
}
form.oninput=refresh;form.onchange=refresh;
form.onsubmit=e=>{e.preventDefault();refresh();try{review(plans());}catch(error){status.textContent=error.message;}};
panel.querySelector('#addRoute').onclick=()=>route()?.querySelector('.template').focus();
function mode(advanced){
    basic.hidden=advanced;panel.hidden=!advanced;
    (advanced?panel.querySelector('.template'):document.querySelector('#openAdvanced')).focus();
}
document.querySelector('#openAdvanced').onclick=()=>mode(true);
panel.querySelector('#back').onclick=()=>mode(false);
route();
panel.querySelector('#example').onclick=()=>{
    if([...groups.querySelectorAll('input,textarea')].some(el=>el.value.trim()) &&
        !confirm('Replace the current entries with the example?'))return;
    groups.replaceChildren();sequence=0;
    for(const [index,sizes] of [[4,4,2],[2]].entries()){
        const g=route(), t=g.querySelector('.template');
        t.value='EIL1630001 FP DEMO91 F35/I '+(index?'':'0067 ')+'450 EIL P1925 200B240\n\nEIL.DEMO'+(index+1)+'..EIL/0200 : SP999';
        t.onblur();
        sizes.forEach((n,k)=>{
            const row=k?flight(g):g.querySelector('.flight');
            row.querySelector('.qty').value=n;
            row.querySelector('.call').value='TEST'+(index?41:11+10*k);
            row.querySelector('.dep').value=index?'1000':k===2?'0930':'0900';
            if(!index&&!k)row.querySelector('.sq').value='0067';
        });
    }refresh();
};
if(location.hash==='#advanced')mode(true);
})();
