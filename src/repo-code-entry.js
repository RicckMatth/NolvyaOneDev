import {EditorState} from '@codemirror/state';
import {EditorView,keymap} from '@codemirror/view';
import {basicSetup} from 'codemirror';
import {html} from '@codemirror/lang-html';
import {css} from '@codemirror/lang-css';
import {javascript} from '@codemirror/lang-javascript';
const language=path=>/\.html?$/i.test(path)?html():/\.css$/i.test(path)?css():/\.[cm]?[jt]sx?$/i.test(path)?javascript({jsx:/x$/i.test(path),typescript:/\.tsx?$/i.test(path)}):[];
const theme=EditorView.theme({
 '&':{height:'100%',backgroundColor:'#ffffff',color:'#182235',fontSize:'14px'},
 '.cm-scroller':{overflow:'auto',fontFamily:'Consolas, "Courier New", monospace'},
 '.cm-gutters':{backgroundColor:'#f7f9fc',color:'#596579',border:'none'},
 '.cm-activeLine, .cm-activeLineGutter':{backgroundColor:'#edf2ff'},
 '&.cm-focused':{outline:'none'},'.cm-content':{caretColor:'#315cf5'}
},{dark:false});
window.NolvyaRepoCode={create(parent,path,content,onChange,onSave){
 return new EditorView({parent,state:EditorState.create({doc:content,extensions:[basicSetup,theme,language(path),EditorView.lineWrapping,
  keymap.of([{key:'Mod-s',run:()=>{onSave();return true}}]),
  EditorView.updateListener.of(u=>{if(u.docChanged)onChange(u.state.doc.toString())})
 ]})})
}};
