// Shared stride calibration. Speed must be measured AFTER collision resolution.
export function locomotionChoice(model, clips, speed, wasMoving = false) {
 speed = Number.isFinite(speed) ? Math.max(0, speed) : 0;
 const moving = speed > (wasMoving ? 0.06 : 0.12);
 const run = speed > 2.4 && clips.run && model.clips.has(clips.run);
 const name = moving ? (run ? clips.run : clips.walk) : clips.idle;
 const resolved = model.clips.has(name) ? name : clips.idle;
 const clip = model.clips.get(resolved);
 const scale = Math.abs(model.group?.scale?.x || 1);
 const authoredSpeed = (clip?.motion?.speed || 1.4 / scale) * scale;
 // No positive lower bound: a blocked character must not tread in place.
 return { name: resolved, moving: moving && resolved !== clips.idle,
  speed: moving ? Math.min(8, speed / Math.max(0.1, authoredSpeed)) : 1 };
}
export function playLocomotion(model, clips, speed, previous = null) {
 const choice = locomotionChoice(model, clips, speed, previous?.moving);
 let layer = model.layers.find(l => l.target === 1 && l.clip.name === choice.name);
 if(!layer) layer = model.play(choice.name, {fade:0.22,loop:true});
 layer.speed = choice.speed;
 return { ...choice, layer };
}
export function turnToward(current, target, dt, rate = 5) {
 const d = Math.atan2(Math.sin(target-current),Math.cos(target-current));
 return current + Math.max(-rate*dt,Math.min(rate*dt,d*(1-Math.exp(-12*dt))));
}
