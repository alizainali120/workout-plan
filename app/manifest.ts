import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest { return {name:'Form Fitness',short_name:'Form',start_url:'/',display:'standalone',background_color:'#111411',theme_color:'#111411',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png'},{src:'/icon-512.png',sizes:'512x512',type:'image/png'}]}; }
