// Scene effects must respect the same ancestor visibility as geometry collection.
export function isEffectivelyVisible(object) {
 if(!object)return false;
 for(let node=object;node;node=node.parent)if(node.visible===false)return false;
 return true;
}
