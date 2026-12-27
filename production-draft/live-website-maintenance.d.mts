export function maintainWebsiteRateRecords(options: {env:NodeJS.ProcessEnv;authorization:string|null;prune:()=>Promise<void>}):Promise<{status:number}>;
