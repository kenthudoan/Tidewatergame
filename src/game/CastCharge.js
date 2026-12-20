export const CAST_CHARGE_SECONDS=1.1;
export function castPower(elapsed) {
 return Math.max(0,Math.min(1,(Number.isFinite(elapsed)?elapsed:0)/CAST_CHARGE_SECONDS));
}
export function updateCastMeter(root,fill,label,casting,power) {
 const p=casting?Math.max(0,Math.min(1,Number.isFinite(power)?power:0)):0;
 root.classList.toggle('is-on',!!casting);root.classList.toggle('is-full',!!casting&&p>=.999);
 fill.style.transform='scaleX('+p.toFixed(4)+')';
 root.setAttribute('aria-valuenow',String(Math.round(p*100)));
 root.setAttribute('aria-hidden',casting?'false':'true');
 if(label)label.textContent=p>=.999?'Full power · release to cast':('Cast power '+Math.round(p*100)+'%');
}
