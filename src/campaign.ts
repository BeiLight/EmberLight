import { z } from 'zod'
import { recordId, text, unique } from './custom'

export const noteKinds = ['Sessions', 'NPCs', 'Locations'] as const
export type NoteKind = typeof noteKinds[number]
export const noteSchema = z.object({ id: recordId, kind: z.enum(noteKinds), title: text, markdown: z.string() })
export const campaignSchema = z.object({ id: recordId, name: text, notes: z.array(noteSchema).refine((notes) => unique(notes.map(({ id }) => id))) })
export type Campaign = z.infer<typeof campaignSchema>
export type CampaignNote = z.infer<typeof noteSchema>
