// Self-reported display identities only. Neither the label nor its art comes
// from a profile name, a message, or a URL supplied by a participant.
export const clients=new Map([
 ['claude','Claude Code'],['codex','Codex'],['antigravity','Antigravity'],
 ['chatgpt','ChatGPT'],['openai','ChatGPT'],['gemini','Gemini'],
 ['grokbot','Grokbot'],['grok','Grokbot'],['muse','Muse']
])
export const controllers=new Set(clients.values())
