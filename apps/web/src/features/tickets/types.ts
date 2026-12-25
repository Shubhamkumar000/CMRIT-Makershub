export interface Ticket {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  equipment: string;
  title: string;
  description: string;
  status: "open" | "in-progress" | "resolved";
  assignedTo?: string;
  createdAt: string;
  updatedAt: string;
}
