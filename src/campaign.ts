import { z } from 'zod'
import { recordId, text, unique } from './custom'

export const noteKinds = ['Sessions', 'NPCs', 'Locations', 'Quests'] as const
export type NotebookScope = 'player' | 'dm'
export type NoteKind = typeof noteKinds[number]
export const noteSchema = z.object({ id: recordId, kind: z.enum(noteKinds), title: text, markdown: z.string() })
export const campaignSchema = z.object({ id: recordId, name: text, notes: z.array(noteSchema).refine((notes) => unique(notes.map(({ id }) => id))) })
export type Campaign = z.infer<typeof campaignSchema>
export type CampaignNote = z.infer<typeof noteSchema>

export function mergeCampaign(local: Campaign | undefined, incoming: Campaign): Campaign {
  const notes = new Map(local?.notes.map((note) => [note.id, note]))
  for (const note of incoming.notes) notes.set(note.id, note)
  return { ...incoming, notes: [...notes.values()] }
}

export function stripSecretSections(markdown: string) {
  let depth = 0
  return markdown.split(/\r?\n/).filter((line) => {
    const marker = line.trim()
    if (/^:::(secret|dm)(?:\s|$)/i.test(marker)) { depth++; return false }
    if (depth && marker === ':::') { depth--; return false }
    return depth === 0
  }).join('\n')
}
