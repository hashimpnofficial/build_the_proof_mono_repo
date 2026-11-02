const urls=['http://localhost:4000/health','http://localhost:5001','http://localhost:5002/login','http://localhost:5005/login'];
for(const url of urls){let ready=false;for(let n=0;n<90;n++){try{const response=await fetch(url,{signal:AbortSignal.timeout(2000)});if(response.ok){ready=true;break;}}catch{}await new Promise(done=>setTimeout(done,500));}if(!ready)throw Error('QA service unavailable: '+url);}
console.log('All four local QA services are ready.');
