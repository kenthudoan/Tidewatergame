// Edge handling is separated from rendering so focus-loss cancellation is testable.
export function castInputEdges(input,memory,panelOpen=false) {
 const cancelled=!!(input.pointerCancelled||!input.enabled||panelOpen);
 input.pointerCancelled=false;
 if(cancelled){memory._castBlockedUntilRelease=true;memory._lmb=false;memory._rmb=false;}
 if(!input.mouseDown)memory._castBlockedUntilRelease=false;
 const lmb=!!(input.mouseDown&&input.enabled&&!cancelled&&!memory._castBlockedUntilRelease);
 const rmb=!!(input.rightDown&&input.enabled&&!cancelled);
 const edges={lmb,rmb,lDown:lmb&&!memory._lmb,lUp:!lmb&&!!memory._lmb,rDown:rmb&&!memory._rmb,cancelled};
 memory._lmb=lmb;memory._rmb=rmb;
 return edges;
}
