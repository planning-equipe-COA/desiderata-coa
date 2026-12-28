from PIL import Image, ImageDraw
s=1024; im=Image.new('RGB',(s,s),'#141614'); d=ImageDraw.Draw(im)
w=[560,430,330,480,250]
for i,c in enumerate(['#a9d08e','#9bc2e6','#ffe94d','#f4a460','#c39bd3']):
    y=212+i*124; x=232 if i%2==0 else 792-w[i]   # le serpentin des priorités
    d.rounded_rectangle((x,y,x+w[i],y+92),26,fill=c)
for n,z in (('icon-512',512),('icon-192',192),('apple-touch-icon',180)): im.resize((z,z),Image.LANCZOS).save(n+'.png')
