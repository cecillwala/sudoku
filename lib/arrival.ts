import { STYLES } from './levels';
import { TIPS } from './tips';

/*
 * Runs before anything is painted, so it is plain text in the page rather than part of the app. It decides what opens:
 * someone who has played here before, or who followed a link to a challenge or back from signing in, goes straight to the
 * game (`data-skip`), and everyone else sees the welcome page. /?welcome always shows it. It also puts the page in the
 * art style of the game that is about to open, and picks the first tip. The key names are the ones in Game.tsx.
 */
export const ARRIVAL = `(function(root,page,search){
if(page!=='/'&&page.slice(0,3)!=='/c/')return;
root.style.setProperty('--from',Math.floor(Math.random()*${TIPS.length}));
var styles=${JSON.stringify(STYLES.map(({ id }) => id))},known=false;
try{
var read=function(key){return JSON.parse(localStorage.getItem(key)||'null')},open=read('sudoku.open');
var game=(open&&read('sudoku.game:'+open))||read('sudoku.game'),path=read('sudoku.path');
if(game&&String(game.v)===String(game.sol))game=null;
known=!!(game||path||read('sudoku.game'));
var next=Math.max.apply(0,[0].concat(Object.keys(path||{}).map(Number)));
var style=read('sudoku.style')||(game?game.p?styles[(game.p-1)%styles.length]:game.s:styles[Math.min(next,44)%styles.length]);
if(styles.indexOf(style)>=0)root.dataset.style=style;
}catch(e){}
if(page!=='/'||search.has('scores')||known&&!search.has('welcome'))root.dataset.skip='';
})(document.documentElement,location.pathname,new URLSearchParams(location.search))`;
