// Ice-crystal halos echo the three copper rings of the lighthouse. The outer
// ring sits at the natural 22 degrees and carries a pair of sundogs.
export const daySky = `
  vec3 sunHalo(vec3 d,vec3 sky,float cover){
    vec3 s=normalize(daySun);
    float a=acos(clamp(dot(d,s),-1.,1.));
    if(a>.62) return sky;
    vec3 side=normalize(cross(vec3(0.,1.,0.),s)), up=cross(s,side);
    vec2 q=vec2(dot(d,side),dot(d,up));
    float turn=atan(q.y,q.x), veil=1.-.72*cover;
    // Long and short rays alternate like the compass over the transfer gate.
    float rays=pow(abs(cos(turn*4.)),26.)+.55*pow(abs(cos(turn*4.+.7854)),40.);
    vec3 light=vec3(1.,.80,.46)*(.50*exp(-a*13.)+1.15*rays*exp(-a*11.5)*smoothstep(.035,.06,a));
    // Red lies on the inside of each ring, blue on the outside.
    for(int i=0;i<3;i++){
      float radius=i==0?.128:i==1?.236:.384, width=i==0?.0105:i==1?.0095:.0085;
      vec3 e=(vec3(a)-radius-vec3(-.55,0.,.60)*width)/width;
      float broken=.45+.55*smoothstep(.34,.62,textureLod(n,vec2(turn*.12+t*.0012,.17+.2*float(i)),3.).r);
      light+=exp(-e*e)*vec3(1.,.90,.72)*broken*(i==0?.13:i==1?.12:.25);
    }
    float level=exp(-pow(q.y/.020,2.));
    float dog=exp(-pow((a-.398)/.017,2.))*level;
    light+=dog*mix(vec3(1.,.62,.30),vec3(.92,.97,1.),smoothstep(.382,.418,a))*.62;
    light+=level*smoothstep(.40,.42,a)*exp(-(a-.40)*13.)*vec3(.9,.95,1.)*.20;
    float disc=1.-smoothstep(.0385,.0410,a);
    vec3 face=mix(vec3(1.95,1.84,1.55),vec3(1.75,1.28,.62),smoothstep(.012,.040,a));
    sky+=light*veil*(1.12-sky*.55);
    return mix(sky,face,disc*(1.-.6*cover));
  }
`
