import type { Json } from "@/integrations/supabase/types";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

export interface Lead {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  source: string;
  source_channel: string;
  source_detail: string | null;
  source_provider: string | null;
  external_id: string | null;
  external_url: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  gclid: string | null;
  fbclid: string | null;
  msclkid: string | null;
  landing_page: string | null;
  first_touch_at: string;
  last_touch_at: string;
  lead_score: number;
  consent_marketing: boolean;
  consent_source: string | null;
  consent_at: string | null;
  metadata: Record<string, Json | undefined>;
  status: string;
  notes: string | null;
  assigned_to: string | null;
  next_step: string | null;
  next_step_date: string | null;
  created_at: string;
  updated_at: string;
}

export type CreateLeadInput = {
  name: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  source: string;
  source_channel?: string;
  source_detail?: string | null;
  source_provider?: string | null;
  external_id?: string | null;
  external_url?: string | null;
  status: string;
  notes?: string | null;
  assigned_to?: string | null;
  next_step?: string | null;
  next_step_date?: string | null;
};

export interface Deal {
  id: string;
  lead_id: string | null;
  title: string;
  value: number;
  currency: string;
  stage: string;
  probability: number;
  expected_close_date: string | null;
  assigned_to: string | null;
  next_step: string | null;
  next_step_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  offer_code?: string | null;
  won_at?: string | null;
  lead?: Lead;
}

export interface ContactHistory {
  id: string;
  lead_id: string | null;
  deal_id: string | null;
  contact_type: string;
  subject: string | null;
  content: string;
  contact_date: string;
  created_by: string | null;
  created_at: string;
}

export interface Booking {
  id: string;
  client_name: string;
  client_email: string;
  client_phone: string | null;
  booking_date: string;
  booking_time: string;
  service_type: string;
  notes: string | null;
  status: string;
  source: string | null;
  lead_id: string | null;
  created_at: string;
  updated_at: string;
}

// Fetch the next page even when the API caps the response below the requested range.
async function allRows<T>(read: (start: number, end: number) => PromiseLike<{ data: unknown[] | null; error: unknown; count: number | null }>) {
  const rows: T[] = [];
  for (;;) {
    const { data, error, count } = await read(rows.length, rows.length + 999);
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...data as T[]);
    if (count != null && rows.length >= count) return rows;
  }
}

export const useCRM = () => {
  const { user } = useAuthContext();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch leads
  const { data: leads = [], isLoading: leadsLoading, isError: leadsError } = useQuery({
    queryKey: ["leads", user?.id],
    enabled: Boolean(user),
    queryFn: () => allRows<Lead>((start, end) => supabase
      .from("leads").select("*", { count: "exact" })
      .order("created_at", { ascending: false }).order("id").range(start, end)),
  });

  // Fetch deals with lead info
  const { data: deals = [], isLoading: dealsLoading } = useQuery({
    queryKey: ["deals", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("deals")
        .select("*, lead:leads(*)")
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      return data as Deal[];
    },
  });

  // Fetch bookings
  const { data: bookings = [], isLoading: bookingsLoading } = useQuery({
    queryKey: ["bookings", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bookings")
        .select("*")
        .order("booking_date", { ascending: true });
      
      if (error) throw error;
      return data as Booking[];
    },
  });

  // Fetch contact history
  const { data: contactHistory = [], isLoading: historyLoading, isError: historyError } = useQuery({
    queryKey: ["contact_history", user?.id],
    enabled: Boolean(user),
    queryFn: () => allRows<ContactHistory>((start, end) => supabase
      .from("contact_history").select("*", { count: "exact" })
      .order("contact_date", { ascending: false }).order("id").range(start, end)),
  });

  // Create lead
  const createLead = useMutation({
    mutationFn: async (lead: CreateLeadInput) => {
      const { data, error } = await supabase
        .from("leads")
        .insert(lead)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["my-day"] });
      toast({ title: "Lead utworzony" });
    },
    onError: (error) => {
      toast({ title: "Błąd", description: error.message, variant: "destructive" });
    },
  });

  // Update lead
  const updateLead = useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Lead> & { id: string }) => {
      const { data, error } = await supabase
        .from("leads")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["my-day"] });
      toast({ title: "Lead zaktualizowany" });
    },
    onError: (error) => {
      toast({ title: "Błąd", description: error.message, variant: "destructive" });
    },
  });

  // Delete lead
  const deleteLead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("leads").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast({ title: "Lead usunięty" });
    },
    onError: (error) => {
      toast({ title: "Błąd", description: error.message, variant: "destructive" });
    },
  });

  // Create deal
  const createDeal = useMutation({
    mutationFn: async (deal: Omit<Deal, "id" | "created_at" | "updated_at" | "lead">) => {
      const { data, error } = await supabase
        .from("deals")
        .insert(deal)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["deals"] });
      queryClient.invalidateQueries({ queryKey: ["my-day"] });
      toast({ title: "Deal utworzony" });
    },
    onError: (error) => {
      toast({ title: "Błąd", description: error.message, variant: "destructive" });
    },
  });

  // Update deal
  const updateDeal = useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Deal> & { id: string }) => {
      const { data, error } = await supabase
        .from("deals")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["deals"] });
      queryClient.invalidateQueries({ queryKey: ["my-day"] });
      toast({ title: "Deal zaktualizowany" });
    },
    onError: (error) => {
      toast({ title: "Błąd", description: error.message, variant: "destructive" });
    },
  });

  // Update booking status
  const updateBooking = useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Booking> & { id: string }) => {
      const { data, error } = await supabase
        .from("bookings")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      toast({ title: "Rezerwacja zaktualizowana" });
    },
    onError: (error) => {
      toast({ title: "Błąd", description: error.message, variant: "destructive" });
    },
  });

  // Add contact history
  const addContactHistory = useMutation({
    mutationFn: async (entry: Omit<ContactHistory, "id" | "created_at">) => {
      const { data, error } = await supabase
        .from("contact_history")
        .insert(entry)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contact_history"] });
      toast({ title: "Wpis dodany" });
    },
    onError: (error) => {
      toast({ title: "Błąd", description: error.message, variant: "destructive" });
    },
  });

  // Calculate stats
  const stats = {
    totalLeads: leads.length,
    newLeads: leads.filter((l) => l.status === "new").length,
    qualifiedLeads: leads.filter((l) => l.status === "qualified").length,
    totalDeals: deals.length,
    dealsValue: deals.reduce((sum, d) => sum + (d.value || 0), 0),
    pendingBookings: bookings.filter((b) => b.status === "pending").length,
    confirmedBookings: bookings.filter((b) => b.status === "confirmed").length,
  };

  return {
    leads,
    deals,
    bookings,
    contactHistory,
    stats,
    deskError: leadsError || historyError,
    isLoading: leadsLoading || dealsLoading || bookingsLoading || historyLoading,
    createLead,
    updateLead,
    deleteLead,
    createDeal,
    updateDeal,
    updateBooking,
    addContactHistory,
  };
};
