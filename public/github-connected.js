(()=>{
 const result=new URLSearchParams(location.search).get('result');
 if(window.opener&&!window.opener.closed){window.opener.postMessage({type:'nolvya-github-auth',result},location.origin);window.close()}
})();
