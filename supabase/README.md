# تفعيل حسابات BAM Board (Supabase) — مرة واحدة بس

الخطوات دي بتاخد حوالي 10 دقايق، ومجانية.

1. **اعمل حساب ومشروع**
   - ادخل [supabase.com](https://supabase.com) ← **Start your project** ← ادخل بحساب GitHub.
   - **New project**: الاسم `BAM Board`، اكتب باسورد للداتابيز (احتفظ بيه عندك)، والمنطقة **Central EU (Frankfurt)** (الأقرب لمصر). ← **Create new project** واستنى دقيقتين.

2. **جهّز الجداول والملفات**
   - من القايمة الشمال: **SQL Editor** ← **New query**.
   - انسخ كل اللي في [`setup.sql`](setup.sql) والزقه ← **Run**. لازم يطلع `Success`.

3. **الدخول بجوجل** (البرنامج بيستخدم حساب جوجل بس، من غير تسجيل بإيميل وباسورد)
   - ادخل [console.cloud.google.com](https://console.cloud.google.com) ← اعمل مشروع جديد اسمه `BAM Board`.
   - **Google Auth Platform** ← **Branding**: اسم التطبيق `BAM Board`، وإيميلك للدعم والتواصل. **Audience**: External، وبعدين **Publish app** (عشان أي حساب جوجل يقدر يدخل، مش حسابات التجربة بس).
   - **Clients** ← **Create client** ← النوع **Web application** ← في **Authorized redirect URIs** حط:
     `https://srvvthpqljctugzryvuo.supabase.co/auth/v1/callback` ← Create، وانسخ **Client ID** و **Client secret**.
   - في Supabase: **Authentication** ← **Sign In / Providers** ← **Google** ← شغّله، والزق Client ID و Client secret ← Save.
   - ممكن كمان تقفل **Email** من نفس الصفحة عشان محدش يعمل حساب بإيميل وباسورد.

4. **روابط الرجوع بعد الدخول**
   - Supabase ← **Authentication** ← **URL Configuration**:
     - **Site URL** = `https://ahmedmelaik.github.io/whitboard/`
     - **Redirect URLs** ← Add URL، ضيف الاتنين دول:
       - `http://127.0.0.1:47321/**` (برنامج الويندوز: المتصفح بيرجع للبرنامج على البورت ده)
       - `https://ahmedmelaik.github.io/whitboard/**` (صفحة حذف الحساب)
     - نسخة الأندرويد هتحتاج رابط تالت خاص بيها (deep link) لما تتعمل.
   - ملحوظة: صفحة جوجل هتكتب "to continue to srvvthpqljctugzryvuo.supabase.co". ده عادي، وتغييره لاسم BAM Board محتاج دومين خاص (Supabase مدفوع).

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
