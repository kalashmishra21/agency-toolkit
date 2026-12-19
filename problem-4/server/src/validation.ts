import { z } from "zod";
export const clientInput = z
  .object({
    name: z.string().trim().min(1).max(200),
    status: z.enum(["active", "paused"]).default("active"),
  })
  .strict();
export const clientUpdate = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  status: z.enum(["active", "paused"]).optional(),
  archived: z.boolean().optional(),
}).strict();
export const taskInput = z
  .object({ title: z.string().trim().min(1).max(300), dueDate: z.iso.date() })
  .strict()
  .refine((task) => task.dueDate >= new Date().toISOString().slice(0, 10), {
    path: ["dueDate"],
    message: "Due date must be today or later (UTC)",
  });
export const taskStatus = z
  .object({
    status: z.enum(["todo", "in_progress", "done"]).optional(),
    dependencyIds: z.array(z.number().int().positive()).max(100).optional(),
  })
  .strict()
  .refine(
    (value) => value.status !== undefined || value.dependencyIds !== undefined,
    "Provide a status or dependencies",
  );
export const listInput = z.object({
  search: z.string().max(200).default(""),
  archived: z.enum(["true", "false"]).default("false"),
  cursor: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export const idInput = z.coerce.number().int().positive();
