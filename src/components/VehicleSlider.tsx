import { Bike, Bus, Car, CarTaxiFront, ChevronLeft, ChevronRight, Sparkles, Truck } from 'lucide-react';
import React, { useRef } from 'react'
import { motion } from "motion/react"


const VEHICLE_CATEGORIES = [
  { title: "All Vehicles", desc: "Browse the full fleet", Icon: CarTaxiFront, tag: "Popular" },
  { title: "Bikes", desc: "Fast & affordable rides", Icon: Bike, tag: "Quick" },
  { title: "Cars", desc: "Comfortable city travel", Icon: Car, tag: "Comfort" },
  { title: "SUVs", desc: "Premium & spacious", Icon: Car, tag: "Premium" },
  { title: "Vans", desc: "Family & group transport", Icon: Bus, tag: "Family" },
  { title: "Trucks", desc: "Heavy & commercial transport", Icon: Truck, tag: "Cargo" }
];

const VehicleSlider = () => {

  
  const sliderRef = useRef<HTMLDivElement>(null)

  const scroll = (dir : "left" | "right") => { 
      if(!sliderRef.current) return
      
      sliderRef.current.scrollBy({left:dir == "left" ? -300 : 300, behavior:"smooth"})
  }
  return (
    <div className='w-full bg-white py-20 px-4 overflow-hidden'>

      <div className='max-w-7xl m-auto'>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className='flex items-center justify-between mb-10'
        >

          <div>

            <div className='flex items-center gap-2 mb-3'>
              <div className='h-px w-8 bg-zinc-900' />
              <span className='text-[10px] font-black uppercase tracking-[0.2rem] text-zinc-400'>Fleet</span>
            </div>

            <h2 className='text-3xl sm:text-4xl font-black tracking-tight text-zinc-900 leading-none'>Vehicles
              <br />

              <span className='relative inline-block'>Categories

                <motion.div
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  transition={{ duration: 0.6, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  className='absolute -bottom-1 left-0 right-0 h-0.5 bg-zinc-900 origin-left'
                />

              </span>
            </h2>

            <p className='text-zinc-400 text-sm mt-3 font-medium'>Choose the ride that fits your journery</p>

          </div>


          <div className='hidden sm:flex items-center gap-2'>

            <motion.div
              whileTap={{ scale: 0.88 }}
              className='w-11 h-11 rounded-2xl border border-zinc-200 bg-white flex items-center justify-center hover:bg-zinc-900 hover:border-zinc-900 hover:text-white disabled:opacity-25 disabled:hover:bg-white disabled:hover:text-zinc-900 disabled:hover:border-zinc-200 transition-all text-zinc-700 shadow-sm'
              onClick={()=>scroll("left")}
            >
              <ChevronLeft size={18} strokeWidth={2.5} />

            </motion.div>


            <motion.div
              whileTap={{ scale: 0.88 }}
              className='w-11 h-11 rounded-2xl border border-zinc-200 bg-white flex items-center justify-center hover:bg-zinc-900 hover:border-zinc-900 hover:text-white disabled:opacity-25 disabled:hover:bg-white disabled:hover:text-zinc-900 disabled:hover:border-zinc-200 transition-all text-zinc-700 shadow-sm'
              onClick={()=>scroll("right")}
            >

              <ChevronRight size={18} strokeWidth={2.5} />
            </motion.div>

          </div>

        </motion.div>

        <div className='relative'>

          <div
            ref={sliderRef}
            className='flex gap-5 pt-20 overflow-x-auto scroll-smooth pb-4 px-1'
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >

            {
              VEHICLE_CATEGORIES.map((c, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 28 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.1 + i * 0.08, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  whileHover={{ y: -8 }}
                  className='group relative min-w-55 sm:min-w-65 shrink-0 cursor-pointer'
                >
                  <div className='relative rounded-2xl border p-6 sm:p-7 overflow-hidden h-full bg-white border-zinc-200 shadow-[0_2px_16px_rgba(0,0,0,0.06)] group-hover:bg-zinc-950 group-hover:border-zinc-950 group-hover:shadow-[0_24px_56px_rgba(0,0,0,0.2)] transition-all duration-300'>

                    <div className='inline-flex items-center gap-1.5 border text-[9px] font-black uppercase tracking-[0.18rem] px-2.5 py-1.5 rounded-full mb-5 bg-zinc-100 text-zinc-500 border-zinc-200 group-hover:bg-white/12 group-hover:text-white group-hover:border-white/15 transition-colors duration-200'>
                      <Sparkles size={8} />
                      {c.tag}
                    </div>

                    <div className='w-14 h-14 rounded-2xl border flex items-center justify-center mb-5 bg-zinc-100 border-zinc-200 group-hover:bg-white/10 group-hover:border-white/15 transition-colors duration-200'>
                      <div className='text-zinc-700 group-hover:text-white transition-colors duration-200'>
                        <c.Icon size={24} strokeWidth={1.4} />
                      </div>
                    </div>

                    <h3 className='text-lg font-black tracking-tight leading-none mb-2 text-zinc-950 group-hover:text-white transition-colors duration-200'>
                      {c.title}
                    </h3>

                    <p className='text-xs font-medium leading-relaxed text-zinc-400 group-hover:text-white/50 transition-colors duration-200'>
                      {c.desc}
                    </p>

                  </div>
                </motion.div>
              ))
            }

          </div>

        </div>


        <motion.div
        initial = {{opacity : 0}}
        whileInView={{opacity : 1}}
        transition={{delay : 0.7}}
        className='flex items-center gap-6 mt-8 pt-6 border-t border-zinc-100' 
        > 

        {
          [
            {num : "6+", label : "Categories"}, 
            {num : "10+", label : "Vehicle types"}, 
            {num : "24/7", label : "Availability"},
          ].map((d,i) => (

            <div key={i} className='flex items-center gap-3'> 
              <p className='text-zinc-900 text-lg font-black tracking-tight'>{d.num}</p>
              <p className='text-zinc-400 text-xs font-medium'>{d.label}</p>
            </div>

          ))
        }

        </motion.div>

      </div>

    </div>
  )
}

export default VehicleSlider