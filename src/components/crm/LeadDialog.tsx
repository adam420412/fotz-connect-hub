import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCRM } from "@/hooks/useCRM";
import WorkingDateInput from "./WorkingDateInput";
import { GROWTH_SOURCES, normalizeLegacySource, providerForGrowthSource } from "@/lib/growthSources";

interface LeadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string | null;
  onClose: () => void;
}

const LeadDialog = ({ open, onOpenChange, leadId, onClose }: LeadDialogProps) => {
  const { leads, createLead, updateLead } = useCRM();
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    company: "",
    source_channel: "manual",
    external_url: "",
    status: "new",
    notes: "",
    next_step: "",
    next_step_date: "",
  });
  const [identityError, setIdentityError] = useState("");

  const existingLead = leadId ? leads.find((l) => l.id === leadId) : null;

  useEffect(() => {
    if (existingLead) {
      setFormData({
        name: existingLead.name,
        email: existingLead.email || "",
        phone: existingLead.phone || "",
        company: existingLead.company || "",
        source_channel: existingLead.source_channel || normalizeLegacySource(existingLead.source),
        external_url: existingLead.external_url || "",
        status: existingLead.status,
        notes: existingLead.notes || "",
        next_step: existingLead.next_step || "",
        next_step_date: existingLead.next_step_date || "",
      });
    } else {
      setFormData({
        name: "",
        email: "",
        phone: "",
        company: "",
        source_channel: "manual",
        external_url: "",
        status: "new",
        notes: "",
        next_step: "",
        next_step_date: "",
      });
    }
  }, [existingLead, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.email.trim() && !formData.phone.trim() && !formData.external_url.trim()) {
      setIdentityError("Podaj email, telefon albo adres profilu LinkedIn/Instagram.");
      return;
    }
    setIdentityError("");

    const original = existingLead && formData.source_channel ===
      (existingLead.source_channel || normalizeLegacySource(existingLead.source)) ? existingLead : null;
    const payload = {
      name: formData.name,
      email: formData.email || null,
      phone: formData.phone || null,
      company: formData.company || null,
      source: original ? original.source : formData.source_channel,
      source_channel: formData.source_channel,
      source_detail: original ? original.source_detail : "manual:crm",
      source_provider: original ? original.source_provider : providerForGrowthSource(formData.source_channel),
      external_url: formData.external_url || null,
      status: formData.status,
      notes: formData.notes || null,
      next_step: formData.next_step || null,
      next_step_date: formData.next_step_date || null,
      assigned_to: existingLead?.assigned_to ?? null,
    };

    try {
      if (existingLead) await updateLead.mutateAsync({ id: existingLead.id, ...payload });
      else await createLead.mutateAsync(payload);
    } catch { return; }

    onOpenChange(false);
    onClose();
  };

  const handleClose = () => {
    onOpenChange(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{existingLead ? "Edytuj lead" : "Nowy lead"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">Imię i nazwisko *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="external_url">Profil LinkedIn / Instagram</Label>
            <Input
              id="external_url"
              type="url"
              value={formData.external_url}
              onChange={(e) => setFormData({ ...formData, external_url: e.target.value })}
              placeholder="https://www.linkedin.com/in/..."
            />
            {identityError && <p className="text-sm text-destructive">{identityError}</p>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="phone">Telefon</Label>
              <Input
                id="phone"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="company">Firma</Label>
              <Input
                id="company"
                value={formData.company}
                onChange={(e) => setFormData({ ...formData, company: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="source_channel">Źródło</Label>
              <Select
                value={formData.source_channel}
                onValueChange={(value) => setFormData({ ...formData, source_channel: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GROWTH_SOURCES.map((source) => (
                    <SelectItem key={source.value} value={source.value}>{source.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select
                value={formData.status}
                onValueChange={(value) => setFormData({ ...formData, status: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">Nowy</SelectItem>
                  <SelectItem value="contacted">Po kontakcie</SelectItem>
                  <SelectItem value="qualified">Kwalifikowany</SelectItem>
                  <SelectItem value="proposal">Oferta wysłana</SelectItem>
                  <SelectItem value="nurture">Nurture</SelectItem>
                  <SelectItem value="lost">Przegrany</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="next_step">Następny krok</Label>
              <Input
                id="next_step"
                value={formData.next_step}
                onChange={(e) => setFormData({ ...formData, next_step: e.target.value })}
                placeholder="np. Zadzwonić z ofertą"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="next_step_date">Data następnego kroku</Label>
              <WorkingDateInput
                id="next_step_date"
                value={formData.next_step_date}
                onChange={(date) => setFormData({ ...formData, next_step_date: date })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">Notatki</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              rows={3}
            />
          </div>


          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={handleClose}>
              Anuluj
            </Button>
            <Button type="submit" disabled={createLead.isPending || updateLead.isPending}>
              {existingLead ? "Zapisz" : "Dodaj lead"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default LeadDialog;
