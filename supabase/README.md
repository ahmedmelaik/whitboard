# تفعيل حسابات BAM Board (Supabase) — مرة واحدة بس

الخطوات دي بتاخد حوالي 10 دقايق، ومجانية.

1. **اعمل حساب ومشروع**
   - ادخل [supabase.com](https://supabase.com) ← **Start your project** ← ادخل بحساب GitHub.
   - **New project**: الاسم `BAM Board`، اكتب باسورد للداتابيز (احتفظ بيه عندك)، والمنطقة **Central EU (Frankfurt)** (الأقرب لمصر). ← **Create new project** واستنى دقيقتين.

2. **جهّز الجداول والملفات**
   - من القايمة الشمال: **SQL Editor** ← **New query**.
   - انسخ كل اللي في [`setup.sql`](setup.sql) والزقه ← **Run**. لازم يطلع `Success`.

3. **إعدادات الإيميل**
   - **Authentication** ← **URL Configuration** ← **Site URL** = `https://ahmedmelaik.github.io/whitboard/` ← Save.
     (ده الرابط اللي بيفتح بعد ما حد يأكّد إيميله.)
   - تأكيد الإيميل شغال من الأول (**Authentication** ← **Sign In / Providers** ← Email ← **Confirm email**). سيبه شغال.
     ملحوظة: الخطة المجانية بتبعت عدد قليل من رسايل الإيميل في الساعة. لو احتجت أكتر بعدين، نربط SMTP (زي Resend أو Brevo).

4. **ابعتلي المفتاحين**
   - **Project Settings** ← **API Keys**: انسخ **Publishable key** (بيبدأ بـ `sb_publishable_`).
   - **Project Settings** ← **Data API** (أو الصفحة الرئيسية للمشروع): انسخ **Project URL** (شكله `https://xxxx.supabase.co`).
   - المفتاحين دول **عامّين** ومسموح يتحطوا في البرنامج (الحماية من قواعد RLS في setup.sql).
   - ⚠️ **ما تبعتش** الـ `secret` key ولا `service_role` ولا باسورد الداتابيز لأي حد.

5. **صفحات جوجل بلاي** (سياسة الخصوصية وحذف الحساب) في فولدر `docs/`. بتتفعّل من GitHub: الريبو ← **Settings** ← **Pages** ← Branch: `whiteboard-app` و Folder: `/docs` ← Save.
   - سياسة الخصوصية: `https://ahmedmelaik.github.io/whitboard/privacy.html`
   - حذف الحساب: `https://ahmedmelaik.github.io/whitboard/delete-account.html`

## ملاحظات
- المشروع المجاني على Supabase **بيقف لوحده لو محدش استخدمه أسبوع**. أول ما حد يفتح البرنامج ويزامن بيفضل شغال؛ ولو وقف، ادخل supabase.com ودوس **Restore**.
- المساحة المجانية: 1 جيجا ملفات سبورات و 500 ميجا داتابيز.
- المفتاحين بيتكتبوا في `src/cloud-config.js` (البرنامج) و `docs/config.js` (صفحة حذف الحساب).

## إزاي المزامنة شغالة
- جدول `boards`: سطر لكل سبورة (`id`, `rev` = وقت آخر تعديل، `deleted`, `meta`).
- الملف نفسه في Storage bucket اسمه `boards`: `<user_id>/<board_id>.board` (نفس صيغة ملف `.board` بالظبط).
- الأحدث يكسب. الحذف بيتسجّل (`deleted = true`) عشان يوصل لكل الأجهزة.
- بتزامن: لما تدخل، بعد كل حفظ بـ 4 ثواني، كل دقيقة، ولما البرنامج يرجع قدامك. وما بتشتغلش وأنت بتكتب بالقلم.
- الكود كله في `src/cloud.js` (fetch عادي من غير مكتبات)، فنسخة الأندرويد (WebView) بتستخدمه زي ما هو.
