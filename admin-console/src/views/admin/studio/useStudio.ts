import {ref} from 'vue'
import {useAppStore} from '@/stores/app'
export function useStudio(){
  const busy=ref(false), error=ref('')
  const app=useAppStore()
  async function run(work:()=>Promise<unknown>,message?:string){
    if(busy.value)return
    busy.value=true
    error.value=''
    try{
      await work()
      if(message)app.showSuccess(message)
    }catch(e:any){
      error.value=e?.status===403?'当前账号无权执行该操作。':e?.message||'加载失败，请重试'
      app.showError(error.value)
    }finally{busy.value=false}
  }
  return {busy,error,run}
}
