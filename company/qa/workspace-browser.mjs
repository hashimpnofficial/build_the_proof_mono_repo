// Run checkWorkspace(page) with a Playwright page against the production company server.
// Fixtures are intercepted only in the test browser; production has no demo fallback.
export async function checkWorkspace(page) {
  const errors=[],failedRequests=[],cancelledPrefetches=[];
  const onError=e=>errors.push(e.message);
  const onConsole=m=>{if(m.type()==="error")errors.push(m.text());};
  const onFailed=r=>{const failure={url:r.url(),error:r.failure()?.errorText};
    if(failure.error==="net::ERR_ABORTED"&&new URL(failure.url).searchParams.has("_rsc"))cancelledPrefetches.push(failure);
    else failedRequests.push(failure);
  };
  page.on("pageerror",onError);page.on("console",onConsole);page.on("requestfailed",onFailed);
  try {
  const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
  const company = {id:uuid(1),slug:"orbit-commerce",displayName:"Orbit Commerce",legalName:"Orbit Commerce Private Limited",yourRole:"OWNER",verificationStatus:"VERIFIED",isSuspended:false,isCareerPageLive:true,description:"Commerce tools for independent businesses.",website:"https://example.com",industry:"TECHNOLOGY",sizeBand:"SIZE_11_50",logoUrl:null};
  const builder={id:uuid(3),displayName:"Aisha Patel",builderProfile:{headline:"Frontend engineer",username:"aisha-patel"}};
  let job={id:uuid(4),title:"Frontend engineer",slug:"frontend-engineer",status:"PUBLISHED",type:"FULL_TIME",workMode:"REMOTE",experienceLevel:"MID",headcount:1,applicationCount:1,newApplicationCount:1,description:"Build thoughtful commerce tools with React and TypeScript. Work with our product team to ship accessible interfaces for independent businesses.",responsibilities:"Build accessible interfaces",requirements:"React and TypeScript",office:null,compensation:null,skills:[],hiringManager:null,createdAt:"2026-09-01T00:00:00Z",updatedAt:"2026-09-01T00:00:00Z"};
  const conversation={id:uuid(5),companyId:company.id,builderId:builder.id,builder,company:{displayName:company.displayName},unread:0,messages:[]};
  const messages=[];
  const candidates=Array.from({length:6},(_,i)=>({id:uuid(10+i),name:["Aisha Patel","Daniel Okafor","Mina Lee","Rohan Shah","Sofia Alvarez","Noah Chen"][i],username:"builder-"+i,headline:["Frontend engineer","Product designer","Data analyst"][i%3],location:"Bengaluru, India",years:3+i,skills:[{name:"React",slug:"react"},{name:"TypeScript",slug:"typescript"}],saved:i%2===0,proofCount:3,proofs:[{id:uuid(30+i),slug:"work-"+i,title:"Commerce analytics workspace",thumbnailUrl:null}]}));
  const application={id:uuid(6),opportunityId:job.id,builderId:builder.id,stage:"APPLIED",createdAt:job.createdAt,updatedAt:job.updatedAt,applicant:{...builder,username:"aisha-patel",headline:"Frontend engineer"},proofs:[],interviews:[],stageEvents:[],internalNote:null};
  await page.unrouteAll({behavior:"wait"});
  await page.route(/\/api\/v1\//,async route=>{
    const url=new URL(route.request().url()),path=url.pathname,method=route.request().method();
    let data=[],meta={hasMore:false,nextCursor:null};
    if(path.endsWith("/auth/refresh"))data={accessToken:"visual-test-token"};
    else if(path.endsWith("/auth/me"))data={id:uuid(2),email:"owner@example.test",displayName:"Aisha Khan",role:"COMPANY_USER",onboardingCompletedAt:"2026-01-01T00:00:00Z"};
    else if(path.endsWith("/companies"))data=[company];
    else if(path.endsWith("/capabilities"))data={talent:true,savedTalent:true,challenges:true,messages:true,media:true,notifications:true};
    else if(path.endsWith("/dashboard-summary"))data={applications:248,shortlisted:36,interviews:12,hired:5,opportunities:1,recent:[{...job,_count:{applications:1}}]};
    else if(path.endsWith("/media"))data={coverUrl:null,gallery:[],socialLinks:[]};
    else if(path.endsWith("/notification-preferences"))data={applications:true,messages:true,challenges:true};
    else if(path.endsWith("/skill-categories"))data=[{id:uuid(7),name:"Technology",slug:"technology"}];
    else if(path.endsWith("/skills"))data=[{id:uuid(8),name:"React",slug:"react",categoryId:uuid(7)}];
    else if(path.endsWith("/talent")){data=candidates.filter(c=>url.searchParams.get("saved")!=="true"||c.saved);meta={...meta,totalCount:data.length};}
    else if(path.includes("/talent/"))data={name:"Aisha Patel",headline:"Frontend engineer",bio:"I build accessible product interfaces.",location:"Bengaluru",skills:["React"],proofs:[{id:uuid(30),title:"Commerce analytics workspace",summary:"An accessible dashboard",description:"A tested interface for commerce analytics.",files:[]}]};
    else if(path.includes("/saved-talent/")){const c=candidates.find(c=>path.endsWith(c.id));if(c)c.saved=method==="PUT";data={saved:method==="PUT"};}
    else if(path.endsWith("/opportunities")){if(method==="POST"){job={...job,...route.request().postDataJSON(),id:uuid(40),status:"DRAFT"};data=job;}else data=[job];}
    else if(path.endsWith("/stage-counts"))data={APPLIED:1,PROOF_REVIEW:0,QUALIFIED:0,SHORTLISTED:0,ASSESSMENT:0,INTERVIEW:0,OFFER:0,HIRED:0,REJECTED:0};
    else if(path.endsWith("/applications"))data=[application];
    else if((path.endsWith("/profile")||path.endsWith("/applicant-profile")))data={user:{email:"builder@example.test"},bio:"I build accessible products",skills:[],proofs:[],experience:[],education:[],socialLinks:[]};
    else if(path.endsWith("/applications/"+application.id))data=application;
    else if(path.endsWith("/stage")&&method==="POST"){application.stage=route.request().postDataJSON().toStage;data=application;}
    else if(path.endsWith("/notes")&&method==="PATCH"){application.internalNote=route.request().postDataJSON().internalNote;data=application;}
    else if(path.endsWith("/conversations")){data=method==="POST"?conversation:[{...conversation,messages:messages.slice(-1)}];}
    else if(path.endsWith("/messages")){if(method==="POST"){const m={...route.request().postDataJSON(),id:uuid(50+messages.length),senderId:uuid(2),createdAt:new Date().toISOString()};messages.push(m);data=m;}else data=[...messages].reverse();}
    else if(path.endsWith("/challenges")&&method==="POST")data={...route.request().postDataJSON(),id:uuid(60),companyId:company.id,status:"DRAFT",resourceObjectIds:[],updatedAt:job.updatedAt};
    await route.fulfill({json:{data,meta,unread:0}});
  });
  const results=[];
  const pages=["dashboard","talent","opportunities/new","applications","saved-talent","profile","messages","settings","challenges/new"];
  for(const width of [1440,1024,390]){
    await page.setViewportSize({width,height:900});
    for(const section of pages){
      await page.goto("http://localhost:5005/company/"+section,{waitUntil:"networkidle"});
      await page.locator(".skeleton-layout").waitFor({state:"hidden"});
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
      if(overflow)throw Error(section+" overflows at "+width);
      if(await page.getByText(/Application error|Something went off track/).count())throw Error(section+" rendering failed");
      results.push({width,section,overflow});
      if(width===1440||width===390)await page.screenshot({path:"C:/Users/muham/Desktop/build-proof-repos/company/qa/"+section.replaceAll("/","-")+"-"+width+".png",fullPage:true});
    }
  }
  await page.setViewportSize({width:1440,height:900});
  await page.goto("http://localhost:5005/company/talent",{waitUntil:"networkidle"});
  await page.getByRole("button",{name:"View Profile"}).first().click();
  await page.getByText("I build accessible product interfaces.").waitFor();
  await page.getByRole("button",{name:"Close",exact:true}).click();
  await page.goto("http://localhost:5005/company/opportunities/new",{waitUntil:"networkidle"});
  await page.getByLabel("Job title").fill("Product engineer");
  await page.getByLabel("Job description").fill(job.description);
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByRole("button",{name:"React",exact:true}).click();
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByLabel("Minimum salary").fill("50000");await page.getByLabel("Maximum salary").fill("90000");
  await page.getByLabel("Period",{exact:true}).selectOption("MONTHLY");
  await page.getByRole("button",{name:"Save draft",exact:true}).click();
  await page.getByText("Draft saved. You can continue editing.").waitFor();
  await page.goto("http://localhost:5005/company/messages?conversation="+conversation.id,{waitUntil:"networkidle"});
  await page.getByLabel("Message",{exact:true}).fill("Thanks for sharing your work.");
  await page.getByRole("button",{name:"Send message",exact:true}).click();
  await page.getByText("Thanks for sharing your work.",{exact:true}).first().waitFor();
  await page.goto("http://localhost:5005/company/applications",{waitUntil:"networkidle"});
  await page.getByRole("button",{name:/View applications/}).first().click();
  await page.getByRole("button",{name:"Review candidate",exact:true}).click();
  await page.getByText("I build accessible products",{exact:true}).waitFor();
  await page.getByLabel("Stage",{exact:true}).selectOption("PROOF_REVIEW");
  await page.getByRole("button",{name:"Update stage",exact:true}).click();
  await page.getByText("Application stage updated.",{exact:true}).waitFor();
  await page.getByLabel("Recruiter notes").fill("Strong accessible interface work.");
  await page.getByRole("button",{name:"Save notes",exact:true}).click();
  await page.getByText("Notes saved.",{exact:true}).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({state:"hidden"});
  await page.waitForFunction(()=>document.activeElement?.id?.startsWith("application-review-"));
  await page.goto("http://localhost:5005/company/saved-talent",{waitUntil:"networkidle"});
  await page.getByLabel("Select Aisha Patel",{exact:true}).check();
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:"Export",exact:true}).click();
  if(!(await download).suggestedFilename().endsWith(".csv"))throw Error("Export did not produce CSV");
  await page.getByRole("button",{name:"Remove 1",exact:true}).click();
  await page.getByRole("button",{name:"Remove candidates",exact:true}).click();
  await page.getByLabel("Select Aisha Patel",{exact:true}).waitFor({state:"hidden"});
  await page.goto("http://localhost:5005/company/settings",{waitUntil:"networkidle"});
  await page.getByRole("button",{name:"Notifications",exact:true}).click();
  await page.getByRole("switch").first().uncheck();
  const preferences=page.waitForRequest(r=>r.url().endsWith("/notification-preferences")&&r.method()==="PATCH");
  await page.getByRole("button",{name:"Save preferences",exact:true}).click();
  if((await preferences).postDataJSON().applications!==false)throw Error("Notification preference payload incorrect");
  await page.goto("http://localhost:5005/company/challenges/new",{waitUntil:"networkidle"});
  await page.getByLabel("Challenge title").fill("Build a commerce dashboard");
  await page.getByRole("button",{name:"React",exact:true}).click();
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByLabel("Objective").fill("Build an accessible commerce dashboard with clear analytics.");
  await page.getByLabel("Deliverables").fill("Working React prototype and a brief explaining key decisions.");
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByLabel("Submission deadline").fill("2099-12-31");
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByRole("button",{name:"Save draft",exact:true}).click();
  await page.getByText("Challenge draft saved.",{exact:true}).waitFor();
  await page.setViewportSize({width:390,height:900});
  await page.goto("http://localhost:5005/company/dashboard",{waitUntil:"networkidle"});
  await page.getByRole("button",{name:"Open navigation"}).click();
  await page.getByRole("dialog").getByRole("link",{name:"Find Talent",exact:true}).click();
  await page.getByRole("heading",{name:"Find Talent",exact:true}).waitFor();
  if(errors.length||failedRequests.length)throw Error(JSON.stringify({errors,failedRequests}));
  return {errors,failedRequests,cancelledPrefetchCount:cancelledPrefetches.length,pages:results,interactions:["candidate drawer","job draft with salary enum","message send","mobile navigation","application stage and notes","keyboard dismissal and focus restoration","saved talent CSV and removal","notification preferences","four-step challenge draft"]};
  } finally {
    page.off("pageerror",onError);page.off("console",onConsole);page.off("requestfailed",onFailed);
  }
}
