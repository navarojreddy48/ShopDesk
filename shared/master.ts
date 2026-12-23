export const directories=['Place','Broker','Technical'] as const
export type DirectoryKind=typeof directories[number]
export const available=(d:{period?:number,through?:number},year:number|null)=>!d.period||year!==null&&d.period<=year&&year<=(d.through??d.period)
export const accountFields={
 father:'Father’s name',aadhaarTail:'Aadhaar last 4 digits',city:'City',pin:'PIN code',local:'Local / outstation',group:'Account group code',mfms:'MFMS ID',owner:'Owner / MD',contact:'Contact person',registration:'GST registration type',residence:'Residence phone',aglW:'AGL wholesale',aglR:'AGL retail',bank:'Bank name',branch:'Branch',bankTail:'Bank account last 4 digits',ifsc:'IFSC',grace:'Grace days'
}
export const itemFields={
 packing:'Packing',lf:'L.F. number',mrp:'MRP (₹)',wholesale:'Wholesale rate (₹)',gst:'GST rate (%)',group:'Item group',manufacturerCode:'Manufacturer code',salesAccount:'Sales account code',purchaseAccount:'Purchase account code',conversion:'Conversion (MT / litre)'
}
export const formats:Record<string,string>={
 aadhaarTail:'[0-9]{4}',bankTail:'[0-9]{4}',pin:'[0-9]{6}',grace:'[0-9]{1,4}',ifsc:'[A-Za-z]{4}0[A-Za-z0-9]{6}',
 mrp:'[0-9]{1,9}([.][0-9]{1,3})?',wholesale:'[0-9]{1,9}([.][0-9]{1,3})?',gst:'[0-9]{1,3}([.][0-9]{1,2})?',conversion:'[0-9]{1,9}([.][0-9]{1,6})?'
}
