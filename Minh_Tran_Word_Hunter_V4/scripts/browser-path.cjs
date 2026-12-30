// CI and Workers Builds use the same locked Linux binary without a separate browser download.
module.exports=async function browserPath(){
  if(process.env.CHROMIUM_PATH)return process.env.CHROMIUM_PATH;
  if(process.platform!=='linux')return undefined;
  const {default:chromium}=await import('@sparticuz/chromium');
  return chromium.executablePath();
};
