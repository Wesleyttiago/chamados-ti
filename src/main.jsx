import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/dm-sans";
import App from "./App.jsx";
import RequesterPortal from "./RequesterPortal.jsx";
import "./styles.css";
import "./enterprise.css";
import "./operations.css";

function Root(){
  const [role,setRole]=useState(()=>["#tecnico","#main"].includes(location.hash)?"technician":"requester");
  useEffect(()=>{
    function sync(){
      const hash=location.hash;
      if(hash==="#tecnico"||hash==="#solicitante"||hash===""){
        setRole(hash==="#tecnico"?"technician":"requester");
        window.scrollTo(0,0);
      }
    }
    window.addEventListener("hashchange",sync);
    return()=>window.removeEventListener("hashchange",sync);
  },[]);
  useEffect(()=>{document.title=(role==="technician"?"Área técnica":"Portal de serviços")+" | Chamados TI";},[role]);
  return role==="technician"?<App/>:<RequesterPortal/>;
}
createRoot(document.getElementById("root")).render(<Root/>);
