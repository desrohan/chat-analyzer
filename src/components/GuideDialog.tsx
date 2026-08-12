import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ExternalLink, Instagram, MessageCircle } from 'lucide-react'

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#8b7cf5]/15 text-xs font-bold text-[#8b7cf5]">
        {n}
      </span>
      <span className="text-sm leading-relaxed text-[#a1a1ab]">{children}</span>
    </li>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-white/[0.09] bg-white/[0.04] px-3 py-2.5 text-xs leading-relaxed text-[#63636e]">
      {children}
    </p>
  )
}

const B = ({ children }: { children: React.ReactNode }) => (
  <b className="font-semibold text-[#f2f2f5]">{children}</b>
)

export default function GuideDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const [platform, setPlatform] = useState('instagram')
  const [device, setDevice] = useState('iphone')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto border-white/[0.09] bg-[#121218] text-[#f2f2f5] sm:rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">How to get your chat data</DialogTitle>
          <DialogDescription className="text-[#63636e]">
            Both exports are free and come straight from the apps. Then drop the file here.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={platform} onValueChange={setPlatform} className="mt-2">
          <TabsList className="grid w-full grid-cols-2 bg-[#17171f]">
            <TabsTrigger value="instagram" className="gap-2">
              <Instagram className="h-4 w-4" strokeWidth={1.75} /> Instagram
            </TabsTrigger>
            <TabsTrigger value="whatsapp" className="gap-2">
              <MessageCircle className="h-4 w-4" strokeWidth={1.75} /> WhatsApp
            </TabsTrigger>
          </TabsList>

          <TabsContent value="instagram" className="mt-4 space-y-4">
            <Tabs value={device} onValueChange={setDevice}>
              <TabsList className="grid w-full grid-cols-3 bg-[#17171f]">
                <TabsTrigger value="iphone">iPhone</TabsTrigger>
                <TabsTrigger value="android">Android</TabsTrigger>
                <TabsTrigger value="web">Web</TabsTrigger>
              </TabsList>

              <TabsContent value="iphone" className="mt-4">
                <ol className="space-y-3">
                  <Step n={1}>Open Instagram, tap your <B>profile picture</B> (bottom right).</Step>
                  <Step n={2}>Tap the <B>☰ menu</B> (top right), then <B>Accounts Centre</B>.</Step>
                  <Step n={3}>Tap <B>Your information and permissions</B>, then <B>Download your information</B>.</Step>
                  <Step n={4}>Tap <B>Download or transfer information</B> and select your Instagram profile.</Step>
                  <Step n={5}>Choose <B>Some of your information</B>, scroll to <B>Messages</B>, tick it, tap <B>Next</B>.</Step>
                  <Step n={6}>Choose <B>Download to device</B>.</Step>
                  <Step n={7}>Set <B>Date range: All time</B>, <B>Format: JSON</B> (not HTML, that format cannot be parsed), <B>Media quality: High</B>, then <B>Create files</B>.</Step>
                  <Step n={8}>Instagram notifies you when it is ready (minutes to a few days). Download the ZIP and drop it here.</Step>
                </ol>
              </TabsContent>

              <TabsContent value="android" className="mt-4">
                <ol className="space-y-3">
                  <Step n={1}>Open Instagram, tap your <B>profile picture</B> (bottom right).</Step>
                  <Step n={2}>Tap <B>☰</B> (top right), then <B>Accounts Centre</B>.</Step>
                  <Step n={3}><B>Your information and permissions</B>, then <B>Download your information</B>.</Step>
                  <Step n={4}>Select your profile, choose <B>Some of your information</B>, tick <B>Messages</B>.</Step>
                  <Step n={5}><B>Download to device</B>, then <B>Date range: All time</B>, <B>Format: JSON</B>, media quality High, then <B>Create files</B>.</Step>
                  <Step n={6}>When the notification arrives, download the ZIP. It lands in <B>Files → Downloads</B>. Drop it here, or unzip and drop the message_*.json files.</Step>
                </ol>
              </TabsContent>

              <TabsContent value="web" className="mt-4">
                <ol className="space-y-3">
                  <Step n={1}>Go to <a className="font-medium text-[#8b7cf5] underline underline-offset-2" href="https://accountscenter.instagram.com/info_and_permissions/dyi" target="_blank" rel="noreferrer">Accounts Centre → Download your information <ExternalLink className="inline h-3 w-3" /></a> (fastest path).</Step>
                  <Step n={2}>Or on instagram.com: <B>More</B> (bottom left), then <B>Your activity</B>, then <B>Download your information</B>.</Step>
                  <Step n={3}>Select profile, choose <B>Some of your information</B>, tick <B>Messages</B>, tap Next.</Step>
                  <Step n={4}><B>Download to device</B>, then <B>Date range: All time</B>, <B>Format: JSON</B>, then Create files.</Step>
                  <Step n={5}>You will get an email or app notification when ready. Download, then drop the ZIP or the loose JSONs here.</Step>
                </ol>
              </TabsContent>
            </Tabs>

            <Note>
              Instagram exports take anywhere from minutes to a few days depending on account size.
              While you wait, use <B>Try the demo</B> to explore the dashboard with sample data.
            </Note>
          </TabsContent>

          <TabsContent value="whatsapp" className="mt-4 space-y-4">
            <Tabs defaultValue="wa-iphone">
              <TabsList className="grid w-full grid-cols-2 bg-[#17171f]">
                <TabsTrigger value="wa-iphone">iPhone</TabsTrigger>
                <TabsTrigger value="wa-android">Android</TabsTrigger>
              </TabsList>

              <TabsContent value="wa-iphone" className="mt-4">
                <ol className="space-y-3">
                  <Step n={1}>Open WhatsApp and open the <B>chat</B> you want to analyze.</Step>
                  <Step n={2}>Tap the <B>contact or group name</B> at the top.</Step>
                  <Step n={3}>Scroll down and tap <B>Export Chat</B>.</Step>
                  <Step n={4}>Choose <B>Without Media</B> (faster, and text is what we analyze), or <B>Attach Media</B> if you want media counts.</Step>
                  <Step n={5}>In the share sheet, choose <B>Save to Files</B> or AirDrop it to your computer.</Step>
                  <Step n={6}>Drop the resulting <B>.txt</B> (or the ZIP if you attached media) here.</Step>
                </ol>
              </TabsContent>

              <TabsContent value="wa-android" className="mt-4">
                <ol className="space-y-3">
                  <Step n={1}>Open WhatsApp and open the <B>chat</B>.</Step>
                  <Step n={2}>Tap <B>⋮</B> (top right), then <B>More</B>, then <B>Export chat</B>.</Step>
                  <Step n={3}>Choose <B>Without media</B>.</Step>
                  <Step n={4}>Share it to yourself (Gmail, Drive, or save to device).</Step>
                  <Step n={5}>Drop the <B>WhatsApp Chat with ....txt</B> file here.</Step>
                </ol>
              </TabsContent>
            </Tabs>

            <Note>
              WhatsApp exports one chat at a time, so repeat per conversation. You can drop several
              .txt files at once and switch between them in the dashboard.
            </Note>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
