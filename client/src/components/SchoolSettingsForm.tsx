import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertSchoolSettingsSchema, type InsertSchoolSettings, type SchoolSettings } from "@shared/schema";
import { useSchoolSettings, useUpdateSchoolSettings } from "@/hooks/use-students";
import { 
  Form, 
  FormControl, 
  FormField, 
  FormItem, 
  FormLabel, 
  FormMessage 
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { School, Upload, Loader2 } from "lucide-react";
import { useEffect } from "react";

export function SchoolSettingsForm() {
  const { data: settings, isLoading } = useSchoolSettings();
  const updateSettings = useUpdateSchoolSettings();
  
  const form = useForm<InsertSchoolSettings>({
    resolver: zodResolver(insertSchoolSettingsSchema),
    defaultValues: {
      schoolName: "",
      logo: "",
      term: "Term 1",
      academicYear: "",
      passMark: 50,
      reopeningDate: "",
      vacationDate: "",
    },
  });

  useEffect(() => {
    if (settings) {
      form.reset(settings);
    }
  }, [settings, form]);

  const onLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const img = new Image();
      img.onload = () => {
        const MAX = 300;
        const scale = Math.min(MAX / img.width, MAX / img.height, 1);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL("image/png", 0.85);
        form.setValue("logo", compressed);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const onSubmit = (data: InsertSchoolSettings) => {
    updateSettings.mutate(data);
  };

  if (isLoading) return <Loader2 className="animate-spin mx-auto" />;

  return (
    <Card className="glass-card border-none sm:border-solid mb-8 overflow-hidden">
      <div className="h-2 bg-gradient-to-r from-primary to-primary/40" />
      <CardHeader>
        <div className="w-10 h-10 rounded-xl bg-primary/5 dark:bg-primary/10 flex items-center justify-center mb-4">
          <School className="w-5 h-5 text-primary" />
        </div>
        <CardTitle>School Information</CardTitle>
        <CardDescription>Setup your school profile for report cards</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="schoolName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>School Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter school name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormItem>
                <FormLabel>School Logo</FormLabel>
                <FormControl>
                  <div className="flex items-center gap-4">
                    <Input type="file" accept="image/*" onChange={onLogoChange} className="hidden" id="logo-upload" />
                    <Button type="button" variant="outline" className="w-full gap-2" onClick={() => document.getElementById('logo-upload')?.click()}>
                      <Upload className="w-4 h-4" />
                      {form.watch("logo") ? "Change Logo" : "Upload Logo"}
                    </Button>
                    {form.watch("logo") && (
                      <div className="w-10 h-10 rounded border overflow-hidden flex-shrink-0">
                        <img src={form.watch("logo") || ''} alt="Logo" className="w-full h-full object-contain" />
                      </div>
                    )}
                  </div>
                </FormControl>
              </FormItem>
              <FormField
                control={form.control}
                name="term"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Term</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select term" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Term 1">Term 1</SelectItem>
                        <SelectItem value="Term 2">Term 2</SelectItem>
                        <SelectItem value="Term 3">Term 3</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="academicYear"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Academic Year</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. 2025/2026" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="passMark"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pass Mark (%)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        placeholder="e.g. 50"
                        data-testid="input-pass-mark"
                        {...field}
                        value={field.value ?? 50}
                        onChange={(e) => field.onChange(Number(e.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="vacationDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vacation Date (School Closes)</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        data-testid="input-vacation-date"
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="reopeningDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Reopening Date (Next Term Begins)</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        data-testid="input-reopening-date"
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <Button type="submit" className="w-full" disabled={updateSettings.isPending}>
              {updateSettings.isPending ? <Loader2 className="animate-spin" /> : "Save School Settings"}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
